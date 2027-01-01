
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import request from 'supertest';
import { app } from '../app.js';

describe('Sandbox API routes', () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    let controllerError: Error | undefined;

    beforeEach(() => {
        controllerError = undefined;

        // Configure authentication for Sandbox Controller requests.
        vi.stubEnv(
            'SANDBOX_CONTROLLER_TOKEN',
            'sandbox-route-test-token',
        );

        fetchMock = vi.fn(
            async (input: RequestInfo | URL) => {
                const url = String(input);

                // Mock OpenTelemetry requests independently.
                if (url.startsWith('http://localhost:4318/')) {
                    return new Response('', { status: 202 });
                }

                // Mock only Sandbox Controller requests.
                if (url.startsWith('http://127.0.0.1:4010/')) {
                    if (controllerError) {
                        throw controllerError;
                    }

                    return new Response(
                        JSON.stringify({
                            id: 'e570e8e3-d8c2-4cf1-bd55-cee3854ee32b',
                            status: 'PENDING',
                        }),
                        {
                            status: 202,
                            headers: {
                                'Content-Type': 'application/json',
                            },
                        },
                    );
                }

                return new Response('', { status: 404 });
            },
        );

        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        vi.clearAllMocks();
    });

    describe('POST /api/sandboxes', () => {
        it('should create a Python sandbox execution', async () => {
            const payload = {
                language: 'python',
                code: 'print("Hello Sandbox")',
                timeoutSeconds: 30,
            };

            const response = await request(app)
                .post('/api/sandboxes')
                .send(payload);

            expect(response.status).toBe(202);
            expect(response.body.status).toBe('PENDING');

            expect(fetchMock).toHaveBeenCalledWith(
                'http://127.0.0.1:4010/api/sandboxes',
                expect.objectContaining({
                    method: 'POST',
                    body: JSON.stringify(payload),
                }),
            );
        });

        it('should reject unsupported languages', async () => {
            const response = await request(app)
                .post('/api/sandboxes')
                .send({
                    language: 'java',
                    code: 'System.out.println("Hello");',
                });

            expect(response.status).toBe(400);
            expect(
                fetchMock.mock.calls.filter(([url]) =>
                    String(url).startsWith('http://127.0.0.1:4010/'),
                ),
            ).toHaveLength(0);
        });

        it('should reject missing execution code', async () => {
            const response = await request(app)
                .post('/api/sandboxes')
                .send({
                    language: 'python',
                    code: '',
                });

            expect(response.status).toBe(400);
            expect(
                fetchMock.mock.calls.filter(([url]) =>
                    String(url).startsWith('http://127.0.0.1:4010/'),
                ),
            ).toHaveLength(0);
        });

        it('should reject code exceeding 16 KB', async () => {
            const response = await request(app)
                .post('/api/sandboxes')
                .send({
                    language: 'python',
                    code: 'x'.repeat(16 * 1024 + 1),
                });

            expect(response.status).toBe(413);
            expect(
                fetchMock.mock.calls.filter(([url]) =>
                    String(url).startsWith('http://127.0.0.1:4010/'),
                ),
            ).toHaveLength(0);
        });

        it('should reject timeout below 5 seconds', async () => {
            const response = await request(app)
                .post('/api/sandboxes')
                .send({
                    language: 'python',
                    code: 'print("test")',
                    timeoutSeconds: 4,
                });

            expect(response.status).toBe(400);
            expect(
                fetchMock.mock.calls.filter(([url]) =>
                    String(url).startsWith('http://127.0.0.1:4010/'),
                ),
            ).toHaveLength(0);
        });

        it('should reject timeout above 60 seconds', async () => {
            const response = await request(app)
                .post('/api/sandboxes')
                .send({
                    language: 'python',
                    code: 'print("test")',
                    timeoutSeconds: 61,
                });

            expect(response.status).toBe(400);
            expect(
                fetchMock.mock.calls.filter(([url]) =>
                    String(url).startsWith('http://127.0.0.1:4010/'),
                ),
            ).toHaveLength(0);
        });
    });

    describe('GET /api/sandboxes', () => {
        it('should retrieve execution history', async () => {
            const response = await request(app)
                .get('/api/sandboxes?limit=10&offset=0');

            expect(response.status).toBe(202);

            expect(fetchMock).toHaveBeenCalledWith(
                'http://127.0.0.1:4010/api/sandboxes?limit=10&offset=0',
                expect.objectContaining({
                    method: 'GET',
                }),
            );
        });

        it('should reject an invalid history limit', async () => {
            const response = await request(app)
                .get('/api/sandboxes?limit=101');

            expect(response.status).toBe(400);
            expect(
                fetchMock.mock.calls.filter(([url]) =>
                    String(url).startsWith('http://127.0.0.1:4010/'),
                ),
            ).toHaveLength(0);
        });

        it('should reject a negative history offset', async () => {
            const response = await request(app)
                .get('/api/sandboxes?offset=-1');

            expect(response.status).toBe(400);
            expect(
                fetchMock.mock.calls.filter(([url]) =>
                    String(url).startsWith('http://127.0.0.1:4010/'),
                ),
            ).toHaveLength(0);
        });
    });

    describe('Execution-specific routes', () => {
        const executionId =
            'e570e8e3-d8c2-4cf1-bd55-cee3854ee32b';

        it('should retrieve execution status', async () => {
            const response = await request(app)
                .get(`/api/sandboxes/${executionId}`);

            expect(response.status).toBe(202);

            expect(fetchMock).toHaveBeenCalledWith(
                `http://127.0.0.1:4010/api/sandboxes/${executionId}`,
                expect.objectContaining({
                    method: 'GET',
                }),
            );
        });

        it('should retrieve execution logs', async () => {
            const response = await request(app)
                .get(`/api/sandboxes/${executionId}/logs`);

            expect(response.status).toBe(202);

            expect(fetchMock).toHaveBeenCalledWith(
                `http://127.0.0.1:4010/api/sandboxes/${executionId}/logs`,
                expect.objectContaining({
                    method: 'GET',
                }),
            );
        });

        it('should request execution cancellation', async () => {
            const response = await request(app)
                .delete(`/api/sandboxes/${executionId}`);

            expect(response.status).toBe(202);

            expect(fetchMock).toHaveBeenCalledWith(
                `http://127.0.0.1:4010/api/sandboxes/${executionId}`,
                expect.objectContaining({
                    method: 'DELETE',
                }),
            );
        });

        it('should reject invalid execution IDs', async () => {
            const response = await request(app)
                .get('/api/sandboxes/invalid-id');

            expect(response.status).toBe(400);
            expect(
                fetchMock.mock.calls.filter(([url]) =>
                    String(url).startsWith('http://127.0.0.1:4010/'),
                ),
            ).toHaveLength(0);
        });
    });

    describe('Controller communication errors', () => {
        it('should return 502 when controller is unavailable', async () => {
            controllerError = new Error('Connection refused');

            const response = await request(app)
                .get('/api/sandboxes');

            expect(response.status).toBe(502);
            expect(response.body.error).toBe(
                'SANDBOX_CONTROLLER_UNAVAILABLE',
            );
        });

        it('should return 504 when controller request times out', async () => {
            const timeoutError = new Error('Request timed out');
            timeoutError.name = 'TimeoutError';

            controllerError = timeoutError;

            const response = await request(app)
                .get('/api/sandboxes');

            expect(response.status).toBe(504);
            expect(response.body.error).toBe(
                'SANDBOX_CONTROLLER_TIMEOUT',
            );
        });
    });
});
