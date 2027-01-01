import { access } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import {
  KubeConfig,
  KubernetesObjectApi,
  CoreV1Api,
  BatchV1Api,
} from '@kubernetes/client-node';

const EXPECTED_CONTEXT = 'kind-sandbox-controller';
const EXPECTED_CLUSTER = 'kind-sandbox';
const EXPECTED_NODE = 'sandbox-control-plane';
const EXPECTED_RUNTIME = 'gvisor';

export interface SandboxClusterStatus {
  connected: boolean;
  context: string;
  cluster: string;
  node: {
    name: string;
    ready: boolean;
  };
  runtimeClass: {
    name: string;
    handler: string;
  };
}

function getKubeconfigPath(): string {
  return path.resolve(
    process.env.SANDBOX_CONTROLLER_KUBECONFIG?.trim()
    || path.join(homedir(), '.kube', 'kind-sandbox-controller.kubeconfig'),
  );
}

export async function connectSandboxCluster(): Promise<{
  api: KubernetesObjectApi;
  coreApi: CoreV1Api;
  batchApi: BatchV1Api;
  status: SandboxClusterStatus;
}> {
  const kubeConfig = new KubeConfig();
  const kubeconfigPath = getKubeconfigPath();

  await access(kubeconfigPath);
  kubeConfig.loadFromFile(kubeconfigPath);

  const context = kubeConfig.getCurrentContext();

  if (context !== EXPECTED_CONTEXT) {
    throw new Error(`Unexpected Kubernetes context: ${context}`);
  }

  const contextObject = kubeConfig.getContextObject(context);

  if (!contextObject || contextObject.cluster !== EXPECTED_CLUSTER) {
    throw new Error('Kubernetes cluster identity validation failed.');
  }

  const api = KubernetesObjectApi.makeApiClient(kubeConfig);
  const coreApi = kubeConfig.makeApiClient(CoreV1Api);
  const batchApi = kubeConfig.makeApiClient(BatchV1Api);

  const node = await api.read({
    apiVersion: 'v1',
    kind: 'Node',
    metadata: { name: EXPECTED_NODE },
  }) as {
    status?: {
      conditions?: Array<{ type?: string; status?: string }>;
    };
  };

  const nodeReady = node.status?.conditions?.some(
    condition => condition.type === 'Ready' && condition.status === 'True',
  ) ?? false;

  if (!nodeReady) {
    throw new Error(`Sandbox node "${EXPECTED_NODE}" is not Ready.`);
  }

  const runtime = await api.read({
    apiVersion: 'node.k8s.io/v1',
    kind: 'RuntimeClass',
    metadata: { name: EXPECTED_RUNTIME },
  }) as { handler?: string };

  if (runtime.handler !== 'runsc') {
    throw new Error('Expected gVisor runtime handler "runsc".');
  }

  return {
    api,
    coreApi,
    batchApi,
    status: {
      connected: true,
      context,
      cluster: EXPECTED_CLUSTER,
      node: { name: EXPECTED_NODE, ready: nodeReady },
      runtimeClass: {
        name: EXPECTED_RUNTIME,
        handler: runtime.handler,
      },
    },
  };
}
