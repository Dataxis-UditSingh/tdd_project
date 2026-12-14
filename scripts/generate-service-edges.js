const OPENSEARCH_URL = process.env.OPENSEARCH_URL || 'http://localhost:9200';
const TRACE_INDEX = process.env.TRACE_INDEX || 'otel-traces-*';
const EDGE_INDEX = process.env.EDGE_INDEX || 'otel-service-edges';
const LOOKBACK = process.env.LOOKBACK || '15m';

const ignoredPaths = new Set([
  '/v1/logs',
  '/v1/traces',
  '/v1/metrics',
]);

const ignoredPathPrefixes = [
  '/v1/logs',
  '/v1/traces',
  '/v1/metrics',
];

function getService(span) {
  return span?.resource?.attributes?.['service.name'];
}

function getPath(span) {
  return span?.attributes?.['url.path'] || '';
}

function isTelemetryExport(path) {
  return ignoredPaths.has(path) ||
    ignoredPathPrefixes.some(prefix => path.startsWith(prefix));
}

async function searchTraces() {
  const url = `${OPENSEARCH_URL}/${TRACE_INDEX}/_search`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      size: 5000,
      sort: [{ startTime: { order: 'desc' } }],
      query: {
        range: {
          startTime: {
            gte: `now-${LOOKBACK}`,
          },
        },
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Trace search failed: ${response.status} ${await response.text()}`);
  }

  const result = await response.json();
  return result.hits?.hits?.map(hit => hit._source) || [];
}

async function writeEdges(edges) {
  if (!edges.length) {
    console.log('No service edges found in the selected trace window.');
    return;
  }

  const bulkBody = edges.flatMap(edge => [
    {
      index: {
        _index: EDGE_INDEX,
        _id: edge.id,
      },
    },
    {
      from: edge.from,
      to: edge.to,
      endpoint: edge.endpoint,
      method: edge.method,
      traceId: edge.traceId,
      parentSpan: edge.parentSpan,
      childSpan: edge.childSpan,
      observedAt: edge.observedAt,
    },
  ]);

  const response = await fetch(`${OPENSEARCH_URL}/_bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-ndjson' },
    body: bulkBody.map(item => JSON.stringify(item)).join('\n') + '\n',
  });

  if (!response.ok) {
    throw new Error(`Bulk indexing failed: ${response.status} ${await response.text()}`);
  }

  const result = await response.json();

  if (result.errors) {
    const failures = result.items.filter(item => item.index?.error);
    console.error('Bulk indexing errors:', JSON.stringify(failures, null, 2));
    throw new Error('Some edge documents failed to index.');
  }

  console.log(`Indexed/updated ${edges.length} service edge documents.`);
}

function deriveEdges(spans) {
  const clients = spans.filter(
    span => span.kind === 'SPAN_KIND_CLIENT'
  );

  const servers = spans.filter(
    span => span.kind === 'SPAN_KIND_SERVER'
  );

  const serverByParent = new Map();

  for (const server of servers) {
    if (!server.parentSpanId) continue;

    const key = `${server.traceId}:${server.parentSpanId}`;

    if (!serverByParent.has(key)) {
      serverByParent.set(key, []);
    }

    serverByParent.get(key).push(server);
  }

  const edges = new Map();

  for (const client of clients) {
    const from = getService(client);
    const traceId = client.traceId;

    if (!from || !traceId) continue;

    const matchingServers = serverByParent.get(
      `${traceId}:${client.spanId}`
    ) || [];

    for (const server of matchingServers) {
      const to = getService(server);

      const endpoint =
        getPath(client) || getPath(server);

      const method =
        client.attributes?.['http.request.method'] ||
        server.attributes?.['http.request.method'];

      if (!to || to === from) continue;
      if (!endpoint || !method) continue;
      if (isTelemetryExport(endpoint)) continue;

      const edgeId = [
        traceId,
        client.spanId,
        server.spanId,
      ].join('-');

      edges.set(edgeId, {
        id: edgeId,
        from,
        to,
        endpoint,
        method,
        traceId,
        parentSpan: client.spanId,
        childSpan: server.spanId,
        observedAt: new Date().toISOString(),
      });
    }
  }

  return [...edges.values()];
}

async function main() {
  console.log(`OpenSearch: ${OPENSEARCH_URL}`);
  console.log(`Trace index: ${TRACE_INDEX}`);
  console.log(`Lookback: ${LOOKBACK}`);

  const spans = await searchTraces();
  console.log(`Retrieved ${spans.length} spans.`);

  const edges = deriveEdges(spans);

  console.log('\n========== DISCOVERED SERVICE EDGES ==========');
  for (const edge of edges) {
    console.log(
      `${edge.from} -> ${edge.to} | ${edge.method} ${edge.endpoint} | trace ${edge.traceId}`
    );
  }

  console.log(`\nTotal discovered edges: ${edges.length}`);

  if (process.env.DRY_RUN === 'true') {
    console.log('DRY_RUN enabled: OpenSearch indexing skipped.');
    return;
  }

  await writeEdges(edges);
}

main().catch(error => {
  console.error('Service edge generation failed:', error);
  process.exitCode = 1;
});
