import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { VIZ_COLORS } from '../types/visualization.types';
import type { PatternCell3D } from '../types/execution.types';

export interface GridSlotMarkersProps {
  rows: number;
  cols: number;
  spacingX: number;
  spacingY: number;
  activeRow?: number;
}

/**
 * Instanced subtle grid slot tiles beneath the 3D pattern so rows and columns remain legible.
 */
export function Grid3D({ rows, cols, spacingX, spacingY, activeRow }: GridSlotMarkersProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = Math.max(1, rows * cols);

  const boxGeo = useMemo(() => new THREE.BoxGeometry(0.92, 0.92, 0.06), []);
  const boxMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1E293B',
        roughness: 0.7,
        metalness: 0.05,
        transparent: true,
        opacity: 0.48,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      boxGeo.dispose();
      boxMat.dispose();
    };
  }, [boxGeo, boxMat]);

  useEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        dummy.position.set(c * spacingX, -r * spacingY, -0.25);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        color.set(r === activeRow ? '#1E3A5F' : '#1E293B');
        inst.setColorAt(idx, color);
        idx++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, [activeRow, cols, rows, spacingX, spacingY]);

  if (rows <= 0 || cols <= 0) return null;

  return <instancedMesh ref={meshRef} args={[boxGeo, boxMat, count]} receiveShadow />;
}

/**
 * High-performance InstancedMesh fallback for very large pattern outputs (> 150 blocks)
 * preserving 60 FPS without hundreds of separate React Three Fiber nodes.
 */
export function InstancedBlocks3D({
  cells,
  spacingX,
  spacingY,
}: {
  cells: readonly PatternCell3D[];
  spacingX: number;
  spacingY: number;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(0.86, 0.86, 0.36), []);
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }),
    [],
  );

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    cells.forEach((cell, i) => {
      dummy.position.set(
        cell.col * spacingX,
        -cell.row * spacingY,
        cell.state === 'active' ? 0.14 : 0,
      );
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      color.set(
        cell.state === 'active'
          ? VIZ_COLORS.activeElement
          : cell.state === 'error'
            ? VIZ_COLORS.error
            : VIZ_COLORS.completed,
      );
      inst.setColorAt(i, color);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, [cells, spacingX, spacingY]);

  if (cells.length === 0) return null;
  return <instancedMesh ref={meshRef} args={[geo, mat, cells.length]} castShadow receiveShadow />;
}
