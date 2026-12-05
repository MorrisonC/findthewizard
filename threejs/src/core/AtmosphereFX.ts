import * as THREE from 'three';
import type { BiomeId } from './BiomeDressing';

export const ATMOSPHERE_PARTICLE_COUNT = 140;

export interface BiomeParticleConfig {
  color: number;
  size: number;
  opacity: number;
  spreadRadius: number;
  heightRange: number;
  velocity: { x: number; y: number; z: number };
  swayAmplitude: number;
  swayFrequency: number;
  additive: boolean;
}

export const BIOME_PARTICLE_CONFIGS: Record<BiomeId, BiomeParticleConfig> = {
  crag_courtyard: {
    color: 0x94a3b8,
    size: 0.14,
    opacity: 0.48,
    spreadRadius: 15,
    heightRange: 6.5,
    velocity: { x: 0.65, y: -0.18, z: 0.35 },
    swayAmplitude: 0.35,
    swayFrequency: 0.9,
    additive: false,
  },
  wayfarer_town: {
    color: 0xff9f43,
    size: 0.13,
    opacity: 0.85,
    spreadRadius: 13,
    heightRange: 7.0,
    velocity: { x: 0.18, y: 0.95, z: -0.12 },
    swayAmplitude: 0.42,
    swayFrequency: 1.8,
    additive: true,
  },
  undercrypt_cave: {
    color: 0x22d3ee,
    size: 0.12,
    opacity: 0.78,
    spreadRadius: 12,
    heightRange: 5.5,
    velocity: { x: 0.1, y: 0.24, z: 0.12 },
    swayAmplitude: 0.52,
    swayFrequency: 1.4,
    additive: true,
  },
  gothic_keep: {
    color: 0xfbbf24,
    size: 0.1,
    opacity: 0.62,
    spreadRadius: 14,
    heightRange: 6.0,
    velocity: { x: 0.08, y: 0.12, z: -0.06 },
    swayAmplitude: 0.28,
    swayFrequency: 0.85,
    additive: true,
  },
  arcane_garden: {
    color: 0x34d399,
    size: 0.14,
    opacity: 0.88,
    spreadRadius: 13,
    heightRange: 5.0,
    velocity: { x: 0.22, y: 0.16, z: -0.18 },
    swayAmplitude: 0.75,
    swayFrequency: 2.1,
    additive: true,
  },
  observatory_void: {
    color: 0xc084fc,
    size: 0.15,
    opacity: 0.86,
    spreadRadius: 15,
    heightRange: 8.0,
    velocity: { x: -0.1, y: 0.78, z: 0.14 },
    swayAmplitude: 0.45,
    swayFrequency: 1.5,
    additive: true,
  },
};

function wrapCentered(value: number, halfSpan: number): number {
  const span = halfSpan * 2;
  if (span <= 0) return 0;
  let v = (value + halfSpan) % span;
  if (v < 0) v += span;
  return v - halfSpan;
}

function wrapHeight(value: number, minY: number, heightRange: number): number {
  if (heightRange <= 0) return minY;
  let v = (value - minY) % heightRange;
  if (v < 0) v += heightRange;
  return v + minY;
}

/**
 * Single-draw-call GPU-friendly atmospheric particle system (`THREE.Points`, 140
 * particles) with zero per-frame allocations and clean wrapping around `anchorPos`.
 */
export class AtmosphereFX {
  public readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;

  private readonly count = ATMOSPHERE_PARTICLE_COUNT;
  private readonly positions: Float32Array;
  private readonly localOffsets: Float32Array;
  private readonly seeds: Float32Array;
  private readonly positionAttr: THREE.BufferAttribute;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;

  private activeBiome: BiomeId = 'crag_courtyard';
  private config: BiomeParticleConfig = BIOME_PARTICLE_CONFIGS.crag_courtyard;
  private elapsed = 0;

  constructor(initialBiome: BiomeId = 'crag_courtyard') {
    this.positions = new Float32Array(this.count * 3);
    this.localOffsets = new Float32Array(this.count * 3);
    this.seeds = new Float32Array(this.count * 3);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.name = 'AtmosphereFX_Geometry';

    this.positionAttr = new THREE.BufferAttribute(this.positions, 3);
    this.positionAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.positionAttr);

    this.material = new THREE.PointsMaterial({
      name: 'AtmosphereFX_Material',
      color: this.config.color,
      size: this.config.size,
      transparent: true,
      opacity: this.config.opacity,
      depthWrite: false,
      blending: this.config.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'AtmosphereFX_Points';
    this.points.userData.dynamic = true;
    this.points.frustumCulled = false;

    this.initDeterministicParticles();
    this.setBiome(initialBiome);
  }

  private initDeterministicParticles(): void {
    // Golden-ratio quasi-random distribution for even, flicker-free spread
    const phi1 = 0.61803398875;
    const phi2 = 0.32471795724;
    const phi3 = 0.22074408461;
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const u = ((i + 0.5) * phi1) % 1;
      const v = ((i + 0.5) * phi2) % 1;
      const w = ((i + 0.5) * phi3) % 1;

      this.seeds[i3] = 0.65 + u * 0.7; // speed multiplier
      this.seeds[i3 + 1] = v * Math.PI * 2; // phase X
      this.seeds[i3 + 2] = w * Math.PI * 2; // phase Z

      this.localOffsets[i3] = (u * 2 - 1) * this.config.spreadRadius;
      this.localOffsets[i3 + 1] = 0.15 + v * this.config.heightRange;
      this.localOffsets[i3 + 2] = (w * 2 - 1) * this.config.spreadRadius;

      this.positions[i3] = this.localOffsets[i3];
      this.positions[i3 + 1] = this.localOffsets[i3 + 1];
      this.positions[i3 + 2] = this.localOffsets[i3 + 2];
    }
    this.positionAttr.needsUpdate = true;
  }

  public getBiome(): BiomeId {
    return this.activeBiome;
  }

  public setBiome(biome: BiomeId): void {
    const nextConfig = BIOME_PARTICLE_CONFIGS[biome] ?? BIOME_PARTICLE_CONFIGS.crag_courtyard;
    const prevSpread = this.config.spreadRadius || 1;
    const prevHeight = this.config.heightRange || 1;

    this.activeBiome = biome;
    this.config = nextConfig;

    this.material.color.setHex(nextConfig.color);
    this.material.size = nextConfig.size;
    this.material.opacity = nextConfig.opacity;
    this.material.blending = nextConfig.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.material.needsUpdate = true;

    const scaleXZ = nextConfig.spreadRadius / prevSpread;
    const scaleY = nextConfig.heightRange / prevHeight;
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      this.localOffsets[i3] = wrapCentered(this.localOffsets[i3] * scaleXZ, nextConfig.spreadRadius);
      this.localOffsets[i3 + 1] = wrapHeight(
        this.localOffsets[i3 + 1] * scaleY,
        0.15,
        nextConfig.heightRange
      );
      this.localOffsets[i3 + 2] = wrapCentered(
        this.localOffsets[i3 + 2] * scaleXZ,
        nextConfig.spreadRadius
      );
      this.positions[i3] = this.localOffsets[i3];
      this.positions[i3 + 1] = this.localOffsets[i3 + 1];
      this.positions[i3 + 2] = this.localOffsets[i3 + 2];
    }
    this.positionAttr.needsUpdate = true;
  }

  public update(dt: number, anchorPos: { x: number; y: number; z: number }): void {
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.25) : 0;
    const ax = Number.isFinite(anchorPos.x) ? anchorPos.x : 0;
    const ay = Number.isFinite(anchorPos.y) ? anchorPos.y : 0;
    const az = Number.isFinite(anchorPos.z) ? anchorPos.z : 0;

    this.elapsed += safeDt;
    const cfg = this.config;
    const spread = cfg.spreadRadius;
    const heightRange = cfg.heightRange;
    const vx = cfg.velocity.x;
    const vy = cfg.velocity.y;
    const vz = cfg.velocity.z;
    const swayAmp = cfg.swayAmplitude;
    const swayFreq = cfg.swayFrequency;

    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const speedMult = this.seeds[i3];
      const phaseX = this.seeds[i3 + 1];
      const phaseZ = this.seeds[i3 + 2];

      const swayX = Math.sin(this.elapsed * swayFreq + phaseX) * swayAmp;
      const swayZ = Math.cos(this.elapsed * swayFreq * 0.9 + phaseZ) * swayAmp;

      const ox = wrapCentered(
        this.localOffsets[i3] + (vx * speedMult + swayX) * safeDt,
        spread
      );
      const oy = wrapHeight(
        this.localOffsets[i3 + 1] + vy * speedMult * safeDt,
        0.15,
        heightRange
      );
      const oz = wrapCentered(
        this.localOffsets[i3 + 2] + (vz * speedMult + swayZ) * safeDt,
        spread
      );

      this.localOffsets[i3] = ox;
      this.localOffsets[i3 + 1] = oy;
      this.localOffsets[i3 + 2] = oz;

      this.positions[i3] = ax + ox;
      this.positions[i3 + 1] = ay + oy;
      this.positions[i3 + 2] = az + oz;
    }

    this.positionAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
