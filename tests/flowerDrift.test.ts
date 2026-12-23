import { describe, expect, it } from 'vitest';
import { Group, Points } from 'three';
import type { ShaderMaterial } from 'three';
import { createFlowerDrift } from '@/06-world/land/FlowerDrift';

describe('云水九境天华与黄昏萤光', () => {
  it('花瓣带逐粒色彩，萤光只在有暮色权重时出现', () => {
    const parent = new Group();
    const drift = createFlowerDrift(parent, 42, 80);
    const petals = parent.getObjectByName('flower-drift') as Points;
    const motes = parent.getObjectByName('dusk-fireflies') as Points;
    expect(petals).toBeInstanceOf(Points);
    expect(motes).toBeInstanceOf(Points);
    expect(petals.geometry.getAttribute('aTint').count).toBe(80);
    const petalColors = petals.geometry.getAttribute('aTint');
    const unique = new Set(
      Array.from({ length: 80 }, (_, i) =>
        [petalColors.getX(i), petalColors.getY(i), petalColors.getZ(i)].join(','),
      ),
    );
    expect(unique.size).toBeGreaterThan(1);

    const uniforms = (motes.material as ShaderMaterial).uniforms;
    expect(motes.visible).toBe(false);
    expect(uniforms['dusk']!.value).toBe(0);
    drift.update(2, 0.6);
    expect(motes.visible).toBe(true);
    expect(uniforms['dusk']!.value).toBe(0.6);
    expect(uniforms['time']!.value).toBe(2);
    drift.update(3, 0);
    expect(motes.visible).toBe(false);
    expect(uniforms['dusk']!.value).toBe(0);
  });
});
