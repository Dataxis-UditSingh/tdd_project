# Karpenter NVS – KWOK Simulation

## Purpose
Simulates node vertical scaling using Karpenter and the KWOK provider.
This does not resize physical OCI or Kind nodes.

## Custom source patches
Source commit: 8987374bebec3ebe5812b4f7e7c5081f244eeb4d

Apply the patch from the Karpenter source root:

git apply /path/to/0001-nvs-capacity-and-offering-labels.patch

## Build custom controller image

GOOS=linux GOARCH=arm64 \
KO_DOCKER_REPO=kind.local \
KIND_CLUSTER_NAME=tdd-cicd \
ko build --tags=nvs-capacity-label-fix \
sigs.k8s.io/karpenter/kwok

## Instance profiles
- s-4x-arm64-linux: 4 CPU, 16Gi memory
- s-8x-arm64-linux: 8 CPU, 32Gi memory

## Consolidation
WhenEmptyOrUnderutilized, after 30 seconds.

## Environment
Local Kind cluster: tdd-cicd
Architecture: arm64
