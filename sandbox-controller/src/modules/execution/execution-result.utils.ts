export interface ContainerStatusLike {
    name?: string;
    state?: {
        terminated?: {
            exitCode?: number;
        };
    };
}

export function getExecutorExitCode(
    containerStatuses?: ContainerStatusLike[],
): number | null {
    const executor = containerStatuses?.find(
        container => container.name === 'executor',
    );

    const exitCode = executor?.state?.terminated?.exitCode;

    return Number.isInteger(exitCode) ? exitCode! : null;
}