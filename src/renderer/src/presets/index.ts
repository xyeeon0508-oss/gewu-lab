import { DEFAULT_SCENE_SETTINGS, DEFAULT_VIEWPORT, type SceneDocument } from '@renderer/core/types'
import { SCENE_SCHEMA_VERSION } from '@renderer/core/serializer'

export type CurriculumModule = '必修1' | '必修2' | '必修3' | '选必1' | '选必2' | '选必3'

export interface ExperimentCatalogItem {
  id: string
  index: number
  title: string
  module: CurriculumModule
  discipline: '力学' | '电学' | '光学' | '热学' | '近代物理'
  summary: string
  principle: string
  status: 'playable' | 'planned'
  phaseLabel: string
  document?: SceneDocument
}

const NOW = '2026-12-12T00:00:00.000Z'

function makeScene(
  title: string,
  description: string,
  apparatus: SceneDocument['apparatus'],
  connections: SceneDocument['connections'] = [],
  darkRoom = false,
  verticalBoard = false
): SceneDocument {
  return {
    schemaVersion: SCENE_SCHEMA_VERSION,
    meta: { title, description, createdAt: NOW, updatedAt: NOW },
    settings: { ...DEFAULT_SCENE_SETTINGS, viewMode: '3d', darkRoom, verticalBoard },
    viewport: { ...DEFAULT_VIEWPORT },
    apparatus,
    connections
  }
}

/* ============================================================================
 * #01 测量做直线运动物体的瞬时速度（垫高导轨 + 滑轮细绳钩码牵引 + 打点可取出纸带 + 刻度尺）
 * ============================================================================ */
export const PRESET_INCLINE_TICKER_TAPE: SceneDocument = makeScene(
  '测量做直线运动物体的瞬时速度',
  '长木板紧贴实验桌右缘平置（微倾 3° 平衡摩擦），端头定滑轮伸出桌缘，50g 槽码通过细绳悬垂在实验桌下方空中；点击「运行」观察槽码沿桌侧直落、小车经光电门加速并实时 50Hz 打点，完成后可「取出纸带」移至前方刻度尺旁放大精测。',
  [
    {
      id: 'vel_track',
      type: 'inclined-track',
      label: '70cm 桌缘长木板',
      x: 455,
      y: -30,
      z: 0,
      rotation: 0,
      params: { lengthCm: 70, angleDeg: 3, frictionCoeff: 0.05, baseHeightCm: 0 }
    },
    {
      id: 'vel_ticker',
      type: 'ticker-timer',
      label: '50Hz 电火花计时器',
      x: 180,
      y: -30,
      z: 0,
      rotation: 0,
      params: { mode: 'spark', freqHz: 50, powerOn: true }
    },
    {
      id: 'vel_cart',
      type: 'lab-cart',
      label: '实验小车 (300g)',
      x: 310,
      y: -30,
      z: 0,
      rotation: 0,
      params: { massKg: 0.3, flagWidthMm: 12 }
    },
    {
      id: 'vel_tape',
      type: 'paper-tape',
      label: '打点纸带',
      x: 245,
      y: -30,
      z: 0,
      rotation: 0,
      params: { lengthCm: 32, detached: false, recordedDotsCsv: '' }
    },
    {
      id: 'vel_gate',
      type: 'photogate-timer',
      label: '跨轨光电门',
      x: 525,
      y: -30,
      z: 0,
      rotation: 0,
      params: { mode: 'single', lastDeltaMs: 0 }
    },
    {
      id: 'vel_drive_w',
      type: 'hooked-weight',
      label: '50g 桌缘悬垂槽码',
      x: 833,
      y: -30,
      z: -60,
      rotation: 0,
      params: { massGrams: '50', finish: 'brass' }
    },
    {
      id: 'vel_ruler',
      type: 'lab-ruler',
      label: '30cm 精密刻度尺（测取出纸带）',
      x: 410,
      y: 165,
      z: 0,
      rotation: 0,
      params: { upright: false, lengthCm: 30 }
    }
  ]
)

/* ============================================================================
 * #02 探究弹簧弹力与形变量的关系（悬挂法测劲度系数 k）
 * ============================================================================ */
export const PRESET_HOOKE_LAW: SceneDocument = makeScene(
  '悬挂法探究弹簧弹力与形变量关系',
  '铁架台悬挂轻质弹簧（k=20 N/m）与两枚 50g 叠挂钩码，旁边竖立 30cm 刻度尺对比伸长量 Δx=4.90cm。',
  [
    {
      id: 'preset_stand_1',
      type: 'retort-stand',
      label: '铁架台',
      x: -40,
      y: 0,
      z: 0,
      rotation: 0,
      params: { clampHeightCm: 48 }
    },
    {
      id: 'preset_spring_1',
      type: 'coil-spring',
      label: '轻质弹簧 (k=20)',
      x: 28,
      y: 0,
      z: 300,
      rotation: 0,
      params: { stiffness: 20, lengthCm: 12, maxStretchCm: 18 }
    },
    {
      id: 'preset_w1',
      type: 'hooked-weight',
      label: '50g 钩码 #1',
      x: 28,
      y: 0,
      z: 200,
      rotation: 0,
      params: { massGrams: '50', finish: 'chrome' }
    },
    {
      id: 'preset_w2',
      type: 'hooked-weight',
      label: '50g 钩码 #2',
      x: 28,
      y: 0,
      z: 140,
      rotation: 0,
      params: { massGrams: '50', finish: 'brass' }
    },
    {
      id: 'preset_ruler_1',
      type: 'lab-ruler',
      label: '竖立 30cm 刻度尺',
      x: 78,
      y: -10,
      z: 0,
      rotation: 0,
      params: { upright: true, lengthCm: 30 }
    }
  ],
  [
    {
      id: 'p_hook_1',
      fromApparatusId: 'preset_stand_1',
      fromPortId: 'clamp-hook',
      toApparatusId: 'preset_spring_1',
      toPortId: 'hook-top',
      type: 'mechanical'
    },
    {
      id: 'p_hook_2',
      fromApparatusId: 'preset_spring_1',
      fromPortId: 'hook-bottom',
      toApparatusId: 'preset_w1',
      toPortId: 'hook-top',
      type: 'mechanical'
    },
    {
      id: 'p_hook_3',
      fromApparatusId: 'preset_w1',
      fromPortId: 'hook-bottom',
      toApparatusId: 'preset_w2',
      toPortId: 'hook-top',
      type: 'mechanical'
    }
  ]
)

/* ============================================================================
 * #03 探究两个互成角度的力的合成规律（平行四边形定则）
 * ============================================================================ */
export const PRESET_FORCE_COMPOSITION: SceneDocument = makeScene(
  '探究两个互成角度的力的合成规律',
  '3D 竖直磁性演示台（无重力干扰）正对屏幕展开：木质图板与双弹簧测力计贴板平放，直接拖动测力计 A/B 即可实时改变拉绳方向、示数与白纸上的平行四边形合力矢量。',
  [
    {
      id: 'fc_board',
      type: 'rubber-band-board',
      label: '力的合成图板',
      x: 0,
      y: -65,
      z: 0,
      rotation: 0,
      params: { f1N: 2.35, f2N: 2.35, angleBetweenDeg: 97 }
    },
    {
      id: 'fc_scale_a',
      type: 'spring-scale',
      label: '弹簧测力计 A (5N)',
      x: -205,
      y: 115,
      z: 0,
      rotation: 0,
      params: { maxForce: 5 }
    },
    {
      id: 'fc_scale_b',
      type: 'spring-scale',
      label: '弹簧测力计 B (5N)',
      x: 205,
      y: 115,
      z: 0,
      rotation: 0,
      params: { maxForce: 5 }
    },
    {
      id: 'fc_ruler',
      type: 'lab-ruler',
      label: '30cm 刻度尺',
      x: 0,
      y: 285,
      z: 0,
      rotation: 0,
      params: { upright: false, lengthCm: 30 }
    }
  ],
  [],
  false,
  true
)

/* ============================================================================
 * #04 探究加速度与物体受力、物体质量的关系（牛顿第二定律控制变量法）
 * ============================================================================ */
export const PRESET_NEWTON_SECOND: SceneDocument = makeScene(
  '探究加速度与物体受力、质量的关系',
  '长木板紧贴桌缘微倾 3.5° 平衡摩擦（μ=0.06），100g 槽码悬垂桌缘牵引 350g 小车；可将天平上的 50g 砝码直接拖入小车凹槽增重（自动参与加速度演算并随车运动），配合纸带与刻度尺探究 a 与 F、M 的关系。',
  [
    {
      id: 'n2_track',
      type: 'inclined-track',
      label: '桌缘平衡摩擦木板',
      x: 455,
      y: -45,
      z: 0,
      rotation: 0,
      params: { lengthCm: 70, angleDeg: 3.5, frictionCoeff: 0.06, baseHeightCm: 0 }
    },
    {
      id: 'n2_ticker',
      type: 'ticker-timer',
      label: '50Hz 电火花计时器',
      x: 180,
      y: -45,
      z: 0,
      rotation: 0,
      params: { mode: 'spark', freqHz: 50, powerOn: true }
    },
    {
      id: 'n2_cart',
      type: 'lab-cart',
      label: '实验小车 (350g)',
      x: 310,
      y: -45,
      z: 0,
      rotation: 0,
      params: { massKg: 0.35, flagWidthMm: 12 }
    },
    {
      id: 'n2_tape',
      type: 'paper-tape',
      label: '牛二打点纸带',
      x: 245,
      y: -45,
      z: 0,
      rotation: 0,
      params: { lengthCm: 32, detached: false, recordedDotsCsv: '' }
    },
    {
      id: 'n2_drive_w',
      type: 'hooked-weight',
      label: '100g 桌缘悬垂槽码',
      x: 833,
      y: -45,
      z: -60,
      rotation: 0,
      params: { massGrams: '100', finish: 'brass' }
    },
    {
      id: 'n2_scale',
      type: 'digital-scale',
      label: '电子天平',
      x: -40,
      y: 120,
      z: 0,
      rotation: 0,
      params: { sampleMassG: 0, tareG: 0 }
    },
    {
      id: 'n2_spare_w',
      type: 'hooked-weight',
      label: '50g 备测钩码',
      x: -40,
      y: 110,
      z: 44,
      rotation: 0,
      params: { massGrams: '50', finish: 'chrome' }
    },
    {
      id: 'n2_ruler',
      type: 'lab-ruler',
      label: '30cm 精密刻度尺',
      x: 410,
      y: 165,
      z: 0,
      rotation: 0,
      params: { upright: false, lengthCm: 30 }
    }
  ]
)

/* ============================================================================
 * #05 探究平抛运动的特点（斜槽轨道 + 钢球 + 频闪留影轨迹）
 * ============================================================================ */
export const PRESET_PROJECTILE: SceneDocument = makeScene(
  '探究平抛运动的特点',
  '钢球置于平抛斜槽轨道释放端，点击「运行」滚下水平出射口做平抛运动，频闪照相机实时留存等时间间隔 3D 抛物线虚影点，可配合水平刻度尺验证 x=v₀t 与 y=½gt²。',
  [
    {
      id: 'pp_chute',
      type: 'projectile-chute',
      label: '平抛斜槽轨道',
      x: -250,
      y: -10,
      z: 0,
      rotation: 0,
      params: { releaseHeightCm: 20, showStrobeTrail: true }
    },
    {
      id: 'pp_ball',
      type: 'collision-ball',
      label: '平抛钢球',
      x: -310,
      y: -10,
      z: 170,
      rotation: 0,
      params: { massGrams: 50, diameterCm: 2.5, restitution: 0.9, material: 'steel' }
    },
    {
      id: 'pp_strobe',
      type: 'strobe-camera',
      label: '50Hz 频闪照相机',
      x: 80,
      y: 220,
      z: 0,
      rotation: 0,
      params: { freqHz: 50, enabled: true }
    },
    {
      id: 'pp_ruler',
      type: 'lab-ruler',
      label: '50cm 水平测距尺',
      x: 150,
      y: 75,
      z: 0,
      rotation: 0,
      params: { upright: false, lengthCm: 50 }
    }
  ]
)

/* ============================================================================
 * #06 探究向心力大小与半径、角速度、质量的关系
 * ============================================================================ */
export const PRESET_CENTRIPETAL: SceneDocument = makeScene(
  '探究向心力大小与半径、角速度、质量的关系',
  '双变速塔轮向心力演示器配合电子秒表；点击「运行」转盘旋转，调节钢球质量 m、半径 r、角速度 ω 实时观测 F=mω²r 与标尺格数变化。',
  [
    {
      id: 'cf_demo',
      type: 'centripetal-demo',
      label: '向心力演示器',
      x: -40,
      y: 0,
      z: 0,
      rotation: 0,
      params: { massGrams: 50, radiusCm: 10, omegaRadS: 6 }
    },
    {
      id: 'cf_stopwatch',
      type: 'stopwatch',
      label: '电子秒表',
      x: 210,
      y: 70,
      z: 0,
      rotation: 0,
      params: { offsetSec: 0 }
    },
    {
      id: 'cf_ruler',
      type: 'lab-ruler',
      label: '30cm 刻度尺',
      x: -40,
      y: 175,
      z: 0,
      rotation: 0,
      params: { upright: false, lengthCm: 30 }
    }
  ]
)

/* ============================================================================
 * #07 验证机械能守恒定律（铁架台高位竖直打点 + 重锤自由落体纸带）
 * ============================================================================ */
export const PRESET_MECHANICAL_ENERGY: SceneDocument = makeScene(
  '验证机械能守恒定律',
  '铁架台高位夹持 50Hz 竖直电火花打点计时器，200g 黄铜重锤牵引竖直纸带；点击「运行」重锤自由下落打点，完成后可「取出纸带」至刻度尺旁验证 mgh = ½mv²。',
  [
    {
      id: 'me_stand',
      type: 'retort-stand',
      label: '铁架台',
      x: -110,
      y: -10,
      z: 0,
      rotation: 0,
      params: { clampHeightCm: 48 }
    },
    {
      id: 'me_ticker',
      type: 'ticker-timer',
      label: '竖直 50Hz 打点计时器',
      x: -42,
      y: -10,
      z: 360,
      rotation: 0,
      floating: true,
      params: { mode: 'spark', freqHz: 50, powerOn: true, vertical: true }
    },
    {
      id: 'me_weight',
      type: 'hooked-weight',
      label: '200g 自由落体重锤',
      x: -20,
      y: -10,
      z: 280,
      rotation: 0,
      params: { massGrams: '200', finish: 'brass' }
    },
    {
      id: 'me_tape',
      type: 'paper-tape',
      label: '自由落体纸带',
      x: -20,
      y: -10,
      z: 240,
      rotation: 0,
      params: { lengthCm: 36, detached: false, recordedDotsCsv: '' }
    },
    {
      id: 'me_ruler',
      type: 'lab-ruler',
      label: '30cm 刻度尺（测取出纸带）',
      x: 170,
      y: 120,
      z: 0,
      rotation: 0,
      params: { upright: false, lengthCm: 30 }
    }
  ]
)

/* ============================================================================
 * #08 观察电容器的充、放电现象（RC 指数暂态 + 双向灵敏电流计）
 * ============================================================================ */
export const PRESET_CAPACITOR_RC: SceneDocument = makeScene(
  '观察电容器的充、放电现象',
  '2.4V 电源、单刀双掷开关、9500Ω 电阻箱与 250μF 电容器组成 RC 回路（τ≈2.4s）；直接点击 3D 单刀双掷开关在 A（充电）与 B（放电）间切换，观察灵敏电流计反向偏转与电压表指数升降。',
  [
    {
      id: 'rc_psu',
      type: 'dc-power-supply',
      label: '直流电源 (2.4V)',
      x: -290,
      y: -110,
      z: 0,
      rotation: 0,
      params: { voltage: 2.4, internalResistance: 0.5, powerOn: true }
    },
    {
      id: 'rc_spdt',
      type: 'spdt-switch',
      label: '单刀双掷开关 S',
      x: -260,
      y: 110,
      z: 0,
      rotation: 0,
      params: { throwPos: 'a' }
    },
    {
      id: 'rc_rbox',
      type: 'resistance-box',
      label: '电阻箱 (9500Ω)',
      x: -50,
      y: 120,
      z: 0,
      rotation: 0,
      params: { resistance: 9500 }
    },
    {
      id: 'rc_galv',
      type: 'galvanometer',
      label: '双向灵敏电流计 G',
      x: 185,
      y: 110,
      z: 0,
      rotation: 0,
      params: { internalResistance: 100 }
    },
    {
      id: 'rc_cap',
      type: 'capacitor',
      label: '电容器 (250μF)',
      x: 10,
      y: -105,
      z: 0,
      rotation: 0,
      params: { capacitanceUf: 250 }
    },
    {
      id: 'rc_volt',
      type: 'voltmeter',
      label: '电压表 (3V)',
      x: 225,
      y: -115,
      z: 0,
      rotation: 0,
      params: { range: '3', internalResistance: 10000 }
    }
  ],
  [
    { id: 'rc_w1', fromApparatusId: 'rc_psu', fromPortId: 'pos', toApparatusId: 'rc_spdt', toPortId: 'a', type: 'electrical', color: '#dc2626' },
    { id: 'rc_w2', fromApparatusId: 'rc_spdt', fromPortId: 'com', toApparatusId: 'rc_rbox', toPortId: 't1', type: 'electrical', color: '#dc2626' },
    { id: 'rc_w3', fromApparatusId: 'rc_rbox', fromPortId: 't2', toApparatusId: 'rc_galv', toPortId: 'pos', type: 'electrical', color: '#dc2626' },
    { id: 'rc_w4', fromApparatusId: 'rc_galv', fromPortId: 'neg', toApparatusId: 'rc_cap', toPortId: 'pos', type: 'electrical', color: '#2563eb' },
    { id: 'rc_w5', fromApparatusId: 'rc_cap', fromPortId: 'neg', toApparatusId: 'rc_psu', toPortId: 'neg', type: 'electrical', color: '#1e293b' },
    { id: 'rc_w6', fromApparatusId: 'rc_spdt', fromPortId: 'b', toApparatusId: 'rc_psu', toPortId: 'neg', type: 'electrical', color: '#1e293b' },
    { id: 'rc_w7', fromApparatusId: 'rc_cap', fromPortId: 'pos', toApparatusId: 'rc_volt', toPortId: 'r3', type: 'electrical', color: '#ef4444' },
    { id: 'rc_w8', fromApparatusId: 'rc_cap', fromPortId: 'neg', toApparatusId: 'rc_volt', toPortId: 'neg', type: 'electrical', color: '#1e293b' }
  ]
)

/* ============================================================================
 * #09 长度的测量及其测量工具的选用 · 测金属丝的电阻率（伏安法 + 螺旋测微器 + 刻度尺）
 * ============================================================================ */
export const PRESET_VOLT_AMPERE: SceneDocument = makeScene(
  '测量金属丝的电阻率（伏安法 + 螺旋测微器）',
  '镍铬金属丝测试架（L=50cm, d=0.40mm）接入伏安法电路（3V 电源 + 限流变阻器 + 电流表/电压表），旁配螺旋测微器与刻度尺实测 d、L 与 R=U/I 求电阻率 ρ。',
  [
    {
      id: 'va_source',
      type: 'dc-power-supply',
      label: '直流电源 (3V)',
      x: -320,
      y: -130,
      z: 0,
      rotation: 0,
      params: { voltage: 3.0, internalResistance: 0.5, powerOn: true }
    },
    {
      id: 'va_switch',
      type: 'spst-switch',
      label: '开关 S',
      x: -310,
      y: 95,
      z: 0,
      rotation: 0,
      params: { closed: true }
    },
    {
      id: 'va_rheostat',
      type: 'slide-rheostat',
      label: '滑动变阻器 (20Ω)',
      x: -85,
      y: 120,
      z: 0,
      rotation: 0,
      params: { maxResistance: 20, sliderPos: 0.4 }
    },
    {
      id: 'va_ammeter',
      type: 'ammeter',
      label: '电流表 (0.6A)',
      x: 165,
      y: 95,
      z: 0,
      rotation: 0,
      params: { range: '0.6', internalResistance: 0.1 }
    },
    {
      id: 'va_wire',
      type: 'metal-wire-board',
      label: '镍铬金属丝架 (50cm)',
      x: 20,
      y: -110,
      z: 0,
      rotation: 0,
      params: { material: 'nichrome', lengthCm: 50, diameterMm: 0.4 }
    },
    {
      id: 'va_voltmeter',
      type: 'voltmeter',
      label: '电压表 (3V)',
      x: 280,
      y: -115,
      z: 0,
      rotation: 0,
      params: { range: '3', internalResistance: 3000 }
    },
    {
      id: 'va_micro',
      type: 'micrometer',
      label: '螺旋测微器 (d=0.400mm)',
      x: -240,
      y: 235,
      z: 0,
      rotation: 0,
      params: { openingMm: 0.4 }
    },
    {
      id: 'va_ruler',
      type: 'lab-ruler',
      label: '50cm 刻度尺',
      x: 60,
      y: 235,
      z: 0,
      rotation: 0,
      params: { upright: false, lengthCm: 50 }
    }
  ],
  [
    { id: 'w1', fromApparatusId: 'va_source', fromPortId: 'pos', toApparatusId: 'va_switch', toPortId: 't1', type: 'electrical', color: '#dc2626' },
    { id: 'w2', fromApparatusId: 'va_switch', fromPortId: 't2', toApparatusId: 'va_rheostat', toPortId: 'A', type: 'electrical', color: '#dc2626' },
    { id: 'w3', fromApparatusId: 'va_rheostat', fromPortId: 'D', toApparatusId: 'va_ammeter', toPortId: 'r06', type: 'electrical', color: '#dc2626' },
    { id: 'w4', fromApparatusId: 'va_ammeter', fromPortId: 'neg', toApparatusId: 'va_wire', toPortId: 't2', type: 'electrical', color: '#2563eb' },
    { id: 'w5', fromApparatusId: 'va_wire', fromPortId: 't1', toApparatusId: 'va_source', toPortId: 'neg', type: 'electrical', color: '#1e293b' },
    { id: 'w6', fromApparatusId: 'va_wire', fromPortId: 't2', toApparatusId: 'va_voltmeter', toPortId: 'r3', type: 'electrical', color: '#ef4444' },
    { id: 'w7', fromApparatusId: 'va_wire', fromPortId: 't1', toApparatusId: 'va_voltmeter', toPortId: 'neg', type: 'electrical', color: '#1e293b' }
  ]
)

/* ============================================================================
 * #10 用多用电表测量电学中的物理量（欧姆档测电阻 / 二极管单向导电 / 测电压电流）
 * ============================================================================ */
export const PRESET_MULTIMETER: SceneDocument = makeScene(
  '用多用电表测量电学中的物理量',
  '多用电表（欧姆 ×10 档）已接定值电阻实测阻值；可点击 3D 旋钮切换直流电压/电流档，或将红黑表笔改接至右侧半导体二极管测试正反向单向导电性（正向 ~15Ω / 反向 0L）。',
  [
    {
      id: 'mm_dmm',
      type: 'multimeter',
      label: '教学多用电表',
      x: -170,
      y: 10,
      z: 0,
      rotation: 0,
      params: { mode: 'ohm-x10', zeroTrim: 0 }
    },
    {
      id: 'mm_res',
      type: 'fixed-resistor',
      label: '待测定值电阻 (100Ω)',
      x: 20,
      y: -70,
      z: 0,
      rotation: 0,
      params: { resistance: 100 }
    },
    {
      id: 'mm_diode',
      type: 'diode',
      label: '半导体二极管（正反测）',
      x: 20,
      y: 75,
      z: 0,
      rotation: 0,
      params: { forwardDropV: 0.7 }
    },
    {
      id: 'mm_psu',
      type: 'dc-power-supply',
      label: '直流电源 (3V)',
      x: 240,
      y: -115,
      z: 0,
      rotation: 0,
      params: { voltage: 3.0, internalResistance: 0.5, powerOn: true }
    },
    {
      id: 'mm_sw',
      type: 'spst-switch',
      label: '开关',
      x: 200,
      y: 85,
      z: 0,
      rotation: 0,
      params: { closed: true }
    },
    {
      id: 'mm_bulb',
      type: 'light-bulb',
      label: '待测小灯泡',
      x: 330,
      y: 85,
      z: 0,
      rotation: 0,
      params: { ratedVoltage: 2.5, ratedCurrent: 0.3, previewLit: false }
    }
  ],
  [
    { id: 'mm_w1', fromApparatusId: 'mm_dmm', fromPortId: 'red-probe', toApparatusId: 'mm_res', toPortId: 't1', type: 'electrical', color: '#dc2626' },
    { id: 'mm_w2', fromApparatusId: 'mm_dmm', fromPortId: 'black-probe', toApparatusId: 'mm_res', toPortId: 't2', type: 'electrical', color: '#1e293b' },
    { id: 'mm_w3', fromApparatusId: 'mm_psu', fromPortId: 'pos', toApparatusId: 'mm_sw', toPortId: 't1', type: 'electrical', color: '#dc2626' },
    { id: 'mm_w4', fromApparatusId: 'mm_sw', fromPortId: 't2', toApparatusId: 'mm_bulb', toPortId: 't1', type: 'electrical', color: '#dc2626' },
    { id: 'mm_w5', fromApparatusId: 'mm_bulb', fromPortId: 't2', toApparatusId: 'mm_psu', toPortId: 'neg', type: 'electrical', color: '#1e293b' }
  ]
)

/* ============================================================================
 * #11 测量电源的电动势和内阻（闭合电路欧姆定律 U = E − Ir）
 * ============================================================================ */
export const PRESET_EMF_INTERNAL_R: SceneDocument = makeScene(
  '测量电源的电动势和内阻',
  '待测电源（E=3.0V, r=1.5Ω）串联开关、滑动变阻器与电流表，电压表并联电源两端测路端电压 U；拖动 3D 滑片改变电流 I，验证 U = E − Ir 线性关系。',
  [
    {
      id: 'emf_psu',
      type: 'dc-power-supply',
      label: '待测干电池组 (E=3V, r=1.5Ω)',
      x: -260,
      y: -100,
      z: 0,
      rotation: 0,
      params: { voltage: 3.0, internalResistance: 1.5, powerOn: true }
    },
    {
      id: 'emf_volt',
      type: 'voltmeter',
      label: '路端电压表 (3V)',
      x: 10,
      y: -115,
      z: 0,
      rotation: 0,
      params: { range: '3', internalResistance: 3000 }
    },
    {
      id: 'emf_sw',
      type: 'spst-switch',
      label: '开关 S',
      x: -250,
      y: 110,
      z: 0,
      rotation: 0,
      params: { closed: true }
    },
    {
      id: 'emf_rh',
      type: 'slide-rheostat',
      label: '滑动变阻器 (20Ω)',
      x: -10,
      y: 120,
      z: 0,
      rotation: 0,
      params: { maxResistance: 20, sliderPos: 0.5 }
    },
    {
      id: 'emf_amm',
      type: 'ammeter',
      label: '电流表 (0.6A)',
      x: 245,
      y: 80,
      z: 0,
      rotation: 0,
      params: { range: '0.6', internalResistance: 0.1 }
    }
  ],
  [
    { id: 'emf_w1', fromApparatusId: 'emf_psu', fromPortId: 'pos', toApparatusId: 'emf_sw', toPortId: 't1', type: 'electrical', color: '#dc2626' },
    { id: 'emf_w2', fromApparatusId: 'emf_sw', fromPortId: 't2', toApparatusId: 'emf_rh', toPortId: 'A', type: 'electrical', color: '#dc2626' },
    { id: 'emf_w3', fromApparatusId: 'emf_rh', fromPortId: 'D', toApparatusId: 'emf_amm', toPortId: 'r06', type: 'electrical', color: '#dc2626' },
    { id: 'emf_w4', fromApparatusId: 'emf_amm', fromPortId: 'neg', toApparatusId: 'emf_psu', toPortId: 'neg', type: 'electrical', color: '#1e293b' },
    { id: 'emf_w5', fromApparatusId: 'emf_psu', fromPortId: 'pos', toApparatusId: 'emf_volt', toPortId: 'r3', type: 'electrical', color: '#ef4444' },
    { id: 'emf_w6', fromApparatusId: 'emf_psu', fromPortId: 'neg', toApparatusId: 'emf_volt', toPortId: 'neg', type: 'electrical', color: '#1e293b' }
  ]
)

/* ============================================================================
 * #12 验证动量守恒定律（气垫导轨双滑块弹性碰撞 + 双跨轨光电门）
 * ============================================================================ */
export const PRESET_MOMENTUM: SceneDocument = makeScene(
  '验证动量守恒定律（气垫导轨弹性碰撞）',
  '100cm 气垫导轨通气调平，0.30kg 滑块 1（v₀=0.65m/s）与静止 0.20kg 滑块 2 发生弹性正碰；双光电门分别记录碰前与碰后遮光时间验证 m₁v₁ = m₁v₁′ + m₂v₂′。',
  [
    {
      id: 'mom_track',
      type: 'air-track',
      label: '100cm 气垫导轨',
      x: 0,
      y: -25,
      z: 0,
      rotation: 0,
      params: { airPumpOn: true, tiltDeg: 0 }
    },
    {
      id: 'mom_s1',
      type: 'air-slider',
      label: '入射滑块 #1 (0.30kg)',
      x: -330,
      y: -25,
      z: 0,
      rotation: 0,
      params: { massKg: 0.3, flagWidthMm: 10, initVelocityMs: 0.65 }
    },
    {
      id: 'mom_s2',
      type: 'air-slider',
      label: '被碰滑块 #2 (0.20kg)',
      x: 35,
      y: -25,
      z: 0,
      rotation: 0,
      params: { massKg: 0.2, flagWidthMm: 10, initVelocityMs: 0 }
    },
    {
      id: 'mom_g1',
      type: 'photogate-timer',
      label: '光电门 #1（碰前）',
      x: -145,
      y: -25,
      z: 0,
      rotation: 0,
      params: { mode: 'single', lastDeltaMs: 0 }
    },
    {
      id: 'mom_g2',
      type: 'photogate-timer',
      label: '光电门 #2（碰后）',
      x: 225,
      y: -25,
      z: 0,
      rotation: 0,
      params: { mode: 'single', lastDeltaMs: 0 }
    },
    {
      id: 'mom_scale',
      type: 'digital-scale',
      label: '电子天平',
      x: 310,
      y: 175,
      z: 0,
      rotation: 0,
      params: { sampleMassG: 0, tareG: 0 }
    }
  ]
)

/* ============================================================================
 * #13 用单摆测量重力加速度的大小（铁架台直拖起摆 + 秒表 + 游标卡尺）
 * ============================================================================ */
export const PRESET_PENDULUM: SceneDocument = makeScene(
  '用单摆测量重力加速度的大小',
  '铁架台悬挂 32cm 单摆，鼠标或手指可直接拖动摆球拉偏起摆（或点击「运行」），结合电子秒表测全振动周期 T、游标卡尺测球径 d 求 g = 4π²L/T²。',
  [
    {
      id: 'pen_stand',
      type: 'retort-stand',
      label: '铁架台',
      x: -50,
      y: 0,
      z: 0,
      rotation: 0,
      params: { clampHeightCm: 48 }
    },
    {
      id: 'pen_bob',
      type: 'pendulum-bob',
      label: '单摆摆球 (L=32cm)',
      x: 18,
      y: 0,
      z: 140,
      rotation: 0,
      params: { lengthCm: 32, massGrams: 50, amplitudeDeg: 10 }
    },
    {
      id: 'pen_sw',
      type: 'stopwatch',
      label: '电子秒表',
      x: 210,
      y: 75,
      z: 0,
      rotation: 0,
      params: { offsetSec: 0 }
    },
    {
      id: 'pen_caliper',
      type: 'vernier-caliper',
      label: '20分度游标卡尺',
      x: -245,
      y: 135,
      z: 0,
      rotation: 0,
      params: { divisions: '20', openingMm: 20.0 }
    },
    {
      id: 'pen_ruler',
      type: 'lab-ruler',
      label: '竖立刻度尺',
      x: 92,
      y: -10,
      z: 0,
      rotation: 0,
      params: { upright: true, lengthCm: 40 }
    }
  ],
  [
    {
      id: 'pen_h1',
      fromApparatusId: 'pen_stand',
      fromPortId: 'clamp-hook',
      toApparatusId: 'pen_bob',
      toPortId: 'hook-top',
      type: 'mechanical'
    }
  ]
)

/* ============================================================================
 * #14 测量玻璃的折射率（暗室斯涅尔追迹 + 插针法 4 枚定位大头针）
 * ============================================================================ */
export const PRESET_GLASS_REFRACTION: SceneDocument = makeScene(
  '测量玻璃的折射率',
  '暗室环境下 650nm 红光激光器射向矩形光学玻璃砖（n=1.52），并沿入射与出射光路布设 4 枚定位大头针（P₁–P₄），可旋转角度实时验证 n = sinθ₁ / sinθ₂。',
  [
    {
      id: 'opt_laser',
      type: 'laser-pointer',
      label: '650nm 半导体激光器',
      x: -220,
      y: -95,
      z: 0,
      rotation: 26,
      params: { wavelengthNm: 650, beamOn: true }
    },
    {
      id: 'opt_glass',
      type: 'glass-block',
      label: '矩形玻璃砖 (n=1.52)',
      x: 20,
      y: 20,
      z: 0,
      rotation: 0,
      params: { refractiveIndex: 1.52, widthCm: 10, depthCm: 5.2, heightCm: 5.6 }
    },
    {
      id: 'opt_pin1',
      type: 'optical-pin',
      label: '大头针 P₁（入射）',
      x: -115,
      y: -44,
      z: 0,
      rotation: 0,
      params: { headColor: '#ef4444' }
    },
    {
      id: 'opt_pin2',
      type: 'optical-pin',
      label: '大头针 P₂（入射）',
      x: -60,
      y: -17,
      z: 0,
      rotation: 0,
      params: { headColor: '#ef4444' }
    },
    {
      id: 'opt_pin3',
      type: 'optical-pin',
      label: '大头针 P₃（出射）',
      x: 105,
      y: 45,
      z: 0,
      rotation: 0,
      params: { headColor: '#38bdf8' }
    },
    {
      id: 'opt_pin4',
      type: 'optical-pin',
      label: '大头针 P₄（出射）',
      x: 165,
      y: 74,
      z: 0,
      rotation: 0,
      params: { headColor: '#38bdf8' }
    },
    {
      id: 'opt_ruler',
      type: 'lab-ruler',
      label: '30cm 刻度尺',
      x: 40,
      y: 175,
      z: 0,
      rotation: 0,
      params: { upright: false, lengthCm: 30 }
    }
  ],
  [],
  true,
  true
)

/* ============================================================================
 * #15 用双缝干涉实验测量光的波长（光具座共轴 + 3D 实时明暗干涉条纹）
 * ============================================================================ */
export const PRESET_DOUBLE_SLIT: SceneDocument = makeScene(
  '用双缝干涉实验测量光的波长',
  '暗室 100cm 光具座上共轴安装 632nm 单色光源、0.25mm 双缝挡板、白色光屏与干涉测量头；拖动光屏改屏距 L 或调光源波长 λ，光屏实时渲染对应间距 Δx=(L/d)λ 的 3D 干涉条纹。',
  [
    {
      id: 'ds_bench',
      type: 'optical-bench',
      label: '100cm 光具座',
      x: 0,
      y: 0,
      z: 0,
      rotation: 0,
      params: { lengthCm: 100 }
    },
    {
      id: 'ds_lamp',
      type: 'monochromatic-uv-lamp',
      label: '632nm 单色光源',
      x: -365,
      y: 0,
      z: 0,
      rotation: 0,
      params: { wavelengthNm: 632, intensity: 85, enabled: true }
    },
    {
      id: 'ds_slit',
      type: 'slit-plate',
      label: '双缝挡板 (d=0.25mm)',
      x: -145,
      y: 0,
      z: 0,
      rotation: 0,
      params: { mode: 'double', slitSepMm: 0.25, screenDistCm: 42, refWavelengthNm: 632, diameterCm: 5 }
    },
    {
      id: 'ds_screen',
      type: 'light-screen',
      label: '干涉条纹光屏',
      x: 275,
      y: 0,
      z: 0,
      rotation: 0,
      params: { showCrosshair: true, widthCm: 10, heightCm: 6 }
    },
    {
      id: 'ds_eye',
      type: 'micrometer-eyepiece',
      label: '干涉测量头',
      x: 410,
      y: 0,
      z: 0,
      rotation: 0,
      params: { drumReadingMm: 12.45 }
    }
  ],
  [],
  true
)

/* ============================================================================
 * #16 探究影响感应电流方向的因素（楞次定律：磁极可翻转 + 拖磁铁实时偏转）
 * ============================================================================ */
export const PRESET_LENZ_LAW: SceneDocument = makeScene(
  '探究影响感应电流方向的因素（楞次定律）',
  '800 匝带可插拔铁芯螺线管连接零点在中的灵敏电流计；拖动条形磁铁靠近/远离螺线管，或点击「旋转」180° 对调 N/S 极，实时观察表针左右偏转方向反转。',
  [
    {
      id: 'lz_magnet',
      type: 'bar-magnet',
      label: '条形磁铁（拖入线圈）',
      x: -175,
      y: 0,
      z: 0,
      rotation: 180,
      params: { shape: 'bar', fieldStrengthT: 0.35 }
    },
    {
      id: 'lz_coil',
      type: 'inductor-coil',
      label: '800匝螺线管',
      x: 20,
      y: 0,
      z: 0,
      rotation: 0,
      params: { turns: 800, hasIronCore: true }
    },
    {
      id: 'lz_galv',
      type: 'galvanometer',
      label: '灵敏电流计 G',
      x: 245,
      y: 0,
      z: 0,
      rotation: 0,
      params: { internalResistance: 100 }
    }
  ],
  [
    { id: 'lz_w1', fromApparatusId: 'lz_coil', fromPortId: 't1', toApparatusId: 'lz_galv', toPortId: 'pos', type: 'electrical', color: '#dc2626' },
    { id: 'lz_w2', fromApparatusId: 'lz_coil', fromPortId: 't2', toApparatusId: 'lz_galv', toPortId: 'neg', type: 'electrical', color: '#1e293b' }
  ]
)

/* ============================================================================
 * #17 探究变压器原、副线圈电压与匝数的关系（U₁/U₂ = n₁/n₂）
 * ============================================================================ */
export const PRESET_TRANSFORMER: SceneDocument = makeScene(
  '探究变压器原、副线圈电压与匝数的关系',
  '6V 交流信号源驱动可拆学生变压器（原 400 匝 / 副 800 匝），原、副线圈分别并联 15V 电压表（实测 U₁=6.0V, U₂=12.0V）；调节匝数或交流电压实时验证 U₁/U₂ = n₁/n₂。',
  [
    {
      id: 'tf_ac',
      type: 'ac-signal-source',
      label: '交流信号源 (6V/50Hz)',
      x: -280,
      y: -15,
      z: 0,
      rotation: 0,
      params: { voltageVrms: 6, freqHz: 50, waveform: 'sine', powerOn: true }
    },
    {
      id: 'tf_core',
      type: 'transformer',
      label: '可拆变压器 (400:800)',
      x: 0,
      y: -15,
      z: 0,
      rotation: 0,
      params: { primaryTurns: 400, secondaryTurns: 800, primaryVoltageV: 6 }
    },
    {
      id: 'tf_v1',
      type: 'voltmeter',
      label: '原线圈电压表 U₁',
      x: -145,
      y: 155,
      z: 0,
      rotation: 0,
      params: { range: '15', internalResistance: 15000 }
    },
    {
      id: 'tf_v2',
      type: 'voltmeter',
      label: '副线圈电压表 U₂',
      x: 225,
      y: 100,
      z: 0,
      rotation: 0,
      params: { range: '15', internalResistance: 15000 }
    }
  ],
  [
    { id: 'tf_w1', fromApparatusId: 'tf_ac', fromPortId: 'ac1', toApparatusId: 'tf_core', toPortId: 'p1', type: 'electrical', color: '#dc2626' },
    { id: 'tf_w2', fromApparatusId: 'tf_ac', fromPortId: 'ac2', toApparatusId: 'tf_core', toPortId: 'p2', type: 'electrical', color: '#1e293b' },
    { id: 'tf_w3', fromApparatusId: 'tf_core', fromPortId: 'p1', toApparatusId: 'tf_v1', toPortId: 'r15', type: 'electrical', color: '#ef4444' },
    { id: 'tf_w4', fromApparatusId: 'tf_core', fromPortId: 'p2', toApparatusId: 'tf_v1', toPortId: 'neg', type: 'electrical', color: '#1e293b' },
    { id: 'tf_w5', fromApparatusId: 'tf_core', fromPortId: 's1', toApparatusId: 'tf_v2', toPortId: 'r15', type: 'electrical', color: '#2563eb' },
    { id: 'tf_w6', fromApparatusId: 'tf_core', fromPortId: 's2', toApparatusId: 'tf_v2', toPortId: 'neg', type: 'electrical', color: '#1e293b' }
  ]
)

/* ============================================================================
 * #18 利用传感器制作简单的自动控制装置（水浴 NTC 热敏电阻 + 自动吸合继电器点亮警示灯）
 * ============================================================================ */
export const PRESET_SENSOR_CONTROL: SceneDocument = makeScene(
  '利用传感器制作简单的自动控制装置（高温自动报警）',
  '85°C 恒温水浴加热 NTC 热敏电阻使其阻值骤降至 ~15Ω，控制回路电流超过 60mA 自动吸合电磁继电器并点亮受控警示灯；调低水浴温度至 40°C 以下继电器自动断开熄灯！',
  [
    {
      id: 'sc_bath',
      type: 'water-bath-heater',
      label: '水浴加热器 (85°C)',
      x: -270,
      y: -95,
      z: 0,
      rotation: 0,
      params: { targetTempC: 85, heaterOn: true }
    },
    {
      id: 'sc_ntc',
      type: 'thermistor',
      label: 'NTC 热敏传感器',
      x: -270,
      y: -95,
      z: 58,
      rotation: 0,
      params: { mode: 'ntc', temperatureC: 25 }
    },
    {
      id: 'sc_psu1',
      type: 'dc-power-supply',
      label: '控制电源 (6V)',
      x: -270,
      y: 135,
      z: 0,
      rotation: 0,
      params: { voltage: 6.0, internalResistance: 0.5, powerOn: true }
    },
    {
      id: 'sc_relay',
      type: 'relay-module',
      label: '电磁继电器 (阈值60mA)',
      x: 0,
      y: 10,
      z: 0,
      rotation: 0,
      params: { pullInMa: 60, energized: false }
    },
    {
      id: 'sc_psu2',
      type: 'dc-power-supply',
      label: '负载电源 (2.5V)',
      x: 270,
      y: 130,
      z: 0,
      rotation: 0,
      params: { voltage: 2.5, internalResistance: 0.2, powerOn: true }
    },
    {
      id: 'sc_bulb',
      type: 'light-bulb',
      label: '高温报警指示灯',
      x: 260,
      y: -95,
      z: 0,
      rotation: 0,
      params: { ratedVoltage: 2.5, ratedCurrent: 0.3, previewLit: false }
    }
  ],
  [
    { id: 'sc_w1', fromApparatusId: 'sc_psu1', fromPortId: 'pos', toApparatusId: 'sc_ntc', toPortId: 't1', type: 'electrical', color: '#dc2626' },
    { id: 'sc_w2', fromApparatusId: 'sc_ntc', fromPortId: 't2', toApparatusId: 'sc_relay', toPortId: 'coil-1', type: 'electrical', color: '#f59e0b' },
    { id: 'sc_w3', fromApparatusId: 'sc_relay', fromPortId: 'coil-2', toApparatusId: 'sc_psu1', toPortId: 'neg', type: 'electrical', color: '#1e293b' },
    { id: 'sc_w4', fromApparatusId: 'sc_psu2', fromPortId: 'pos', toApparatusId: 'sc_relay', toPortId: 'com', type: 'electrical', color: '#ef4444' },
    { id: 'sc_w5', fromApparatusId: 'sc_relay', fromPortId: 'no', toApparatusId: 'sc_bulb', toPortId: 't1', type: 'electrical', color: '#2563eb' },
    { id: 'sc_w6', fromApparatusId: 'sc_bulb', fromPortId: 't2', toApparatusId: 'sc_psu2', toPortId: 'neg', type: 'electrical', color: '#1e293b' }
  ]
)

/* ============================================================================
 * #19 用油膜法估测油酸分子的大小（浅水盘 + 透明方格板 + 油酸滴管）
 * ============================================================================ */
export const PRESET_OIL_FILM: SceneDocument = makeScene(
  '用油膜法估测油酸分子的大小',
  '30×30cm 浅水盘表面滴入 1:1000 油酸酒精溶液形成单分子油膜，上方覆盖 1cm×1cm 透明方格坐标板数格估测面积 S，实时按 d=V/S 计算分子直径（nm 级）。',
  [
    {
      id: 'of_tray',
      type: 'oil-film-tray',
      label: '油膜法浅水盘',
      x: -45,
      y: 0,
      z: 0,
      rotation: 0,
      params: { drops: 1, dropVolMl: 0.012, concentrationDenom: 1000, filmAreaCm2: 120 }
    },
    {
      id: 'of_grid',
      type: 'grid-plate',
      label: '1cm×1cm 透明方格板',
      x: -45,
      y: 0,
      z: 27,
      rotation: 0,
      params: { cellCm: 1 }
    },
    {
      id: 'of_dropper',
      type: 'oil-dropper',
      label: '油酸酒精滴管瓶',
      x: 230,
      y: -75,
      z: 0,
      rotation: 0,
      params: { concentrationDenom: 1000 }
    },
    {
      id: 'of_syringe',
      type: 'gas-syringe',
      label: '配液量取注射器',
      x: 235,
      y: 105,
      z: 0,
      rotation: 0,
      params: { volumeMl: 20, temperatureC: 25 }
    }
  ]
)

/* ============================================================================
 * #20 探究等温情况下一定质量气体压强与体积的关系（玻意耳定律 PV = C）
 * ============================================================================ */
export const PRESET_BOYLE_LAW: SceneDocument = makeScene(
  '探究等温情况下气体压强与体积的关系（玻意耳定律）',
  '密封 60mL 刻度注射器与数字压强传感器直连联动；直接用鼠标/手指左右推拉 3D 注射器活塞改变气体体积 V，压强传感器数码管按 PV=nRT 实时同步跳变。',
  [
    {
      id: 'bl_syringe',
      type: 'gas-syringe',
      label: '60mL 密封注射器（拖活塞）',
      x: -105,
      y: 0,
      z: 0,
      rotation: 0,
      params: { volumeMl: 30, temperatureC: 25 }
    },
    {
      id: 'bl_sensor',
      type: 'pressure-sensor',
      label: 'DIS 压强传感器',
      x: 105,
      y: 0,
      z: 0,
      rotation: 0,
      params: { pressureKPa: 101.3 }
    },
    {
      id: 'bl_therm',
      type: 'thermometer',
      label: '室温温度计 (25°C)',
      x: 245,
      y: -45,
      z: 0,
      rotation: 0,
      params: { temperatureC: 25 }
    }
  ]
)

/* ============================================================================
 * #21 探究光电效应的规律（紫外光源 + 光电管 + 反向遏止分压回路 + 微安表）
 * ============================================================================ */
export const PRESET_PHOTOELECTRIC: SceneDocument = makeScene(
  '探究光电效应的规律（测遏止电压 Uc）',
  '365nm 紫外单色光照射钠阴极光电管（遏止电压 Uc≈1.12V），电源与滑动变阻器组成分压式反向电压回路；拖动滑片增大反向电压 U 至 Uc 以上，微安表光电流平滑归零！',
  [
    {
      id: 'pe_lamp',
      type: 'monochromatic-uv-lamp',
      label: '365nm 紫外单色光源',
      x: -290,
      y: -115,
      z: 0,
      rotation: 0,
      params: { wavelengthNm: 365, intensity: 80, enabled: true }
    },
    {
      id: 'pe_tube',
      type: 'phototube',
      label: '钠阴极光电管 (Uc=1.12V)',
      x: -70,
      y: -115,
      z: 0,
      rotation: 0,
      params: { cathode: 'sodium', wavelengthNm: 365, intensity: 80 }
    },
    {
      id: 'pe_ua',
      type: 'microammeter',
      label: '高灵敏微安表 (μA)',
      x: 175,
      y: -115,
      z: 0,
      rotation: 0,
      params: { rangeMicroA: '100', internalResistance: 50 }
    },
    {
      id: 'pe_psu',
      type: 'dc-power-supply',
      label: '反向直流电源 (3V)',
      x: -290,
      y: 120,
      z: 0,
      rotation: 0,
      params: { voltage: 3.0, internalResistance: 0.2, powerOn: true }
    },
    {
      id: 'pe_rh',
      type: 'slide-rheostat',
      label: '分压变阻器（调反向电压）',
      x: -35,
      y: 125,
      z: 0,
      rotation: 0,
      params: { maxResistance: 20, sliderPos: 0.2 }
    },
    {
      id: 'pe_volt',
      type: 'voltmeter',
      label: '反向电压表 (3V)',
      x: 215,
      y: 115,
      z: 0,
      rotation: 0,
      params: { range: '3', internalResistance: 10000 }
    }
  ],
  [
    { id: 'pe_w1', fromApparatusId: 'pe_psu', fromPortId: 'neg', toApparatusId: 'pe_rh', toPortId: 'A', type: 'electrical', color: '#1e293b' },
    { id: 'pe_w2', fromApparatusId: 'pe_psu', fromPortId: 'pos', toApparatusId: 'pe_rh', toPortId: 'B', type: 'electrical', color: '#dc2626' },
    { id: 'pe_w3', fromApparatusId: 'pe_rh', fromPortId: 'D', toApparatusId: 'pe_tube', toPortId: 'cathode', type: 'electrical', color: '#dc2626' },
    { id: 'pe_w4', fromApparatusId: 'pe_tube', fromPortId: 'anode', toApparatusId: 'pe_ua', toPortId: 'pos', type: 'electrical', color: '#2563eb' },
    { id: 'pe_w5', fromApparatusId: 'pe_ua', fromPortId: 'neg', toApparatusId: 'pe_rh', toPortId: 'A', type: 'electrical', color: '#1e293b' },
    { id: 'pe_w6', fromApparatusId: 'pe_rh', fromPortId: 'D', toApparatusId: 'pe_volt', toPortId: 'r3', type: 'electrical', color: '#ef4444' },
    { id: 'pe_w7', fromApparatusId: 'pe_rh', fromPortId: 'A', toApparatusId: 'pe_volt', toPortId: 'neg', type: 'electrical', color: '#1e293b' }
  ],
  true
)

/* ============================================================================
 * 高中物理课标 21 个学生必做实验全景目录（必修1–选必3 · 全部 21/21 可交互运行）
 * ============================================================================ */
export const MANDATORY_EXPERIMENTS_21: ExperimentCatalogItem[] = [
  {
    id: 'exp-01-velocity',
    index: 1,
    title: '测量做直线运动物体的瞬时速度',
    module: '必修1',
    discipline: '力学',
    summary: '垫高长木板 + 定滑轮细绳槽码牵引小车 + 50Hz 打点可取出纸带 + 跨轨光电门 + 刻度尺',
    principle: 'v = Δx / Δt，逐差法分析匀变速直线运动（支持取出纸带对照刻度尺测量）',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_INCLINE_TICKER_TAPE
  },
  {
    id: 'exp-02-hooke-law',
    index: 2,
    title: '探究弹簧弹力与形变量的关系',
    module: '必修1',
    discipline: '力学',
    summary: '铁架台悬挂弹簧与叠挂 50g 钩码，竖尺测伸长量 Δx',
    principle: '胡克定律 F = k·Δx（支持实时 3D 磁吸悬挂与阻尼振荡）',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_HOOKE_LAW
  },
  {
    id: 'exp-03-force-composition',
    index: 3,
    title: '探究两个互成角度的力的合成规律',
    module: '必修1',
    discipline: '力学',
    summary: '双弹簧测力计共点拉橡皮筋验证平行四边形定则',
    principle: 'F = √(F₁² + F₂² + 2F₁F₂cosθ) 等效替代验证矢量合成',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_FORCE_COMPOSITION
  },
  {
    id: 'exp-04-newton-second',
    index: 4,
    title: '探究加速度与物体受力、物体质量的关系',
    module: '必修1',
    discipline: '力学',
    summary: '平衡摩擦长木板 + 滑轮槽码牵引 + 可取出打点纸带 + 电子天平',
    principle: 'a = [mg + Mg(sinθ − μcosθ)] / (M + m) 控制变量验证牛顿第二定律',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_NEWTON_SECOND
  },
  {
    id: 'exp-05-projectile',
    index: 5,
    title: '探究平抛运动的特点',
    module: '必修2',
    discipline: '力学',
    summary: '平抛斜槽轨道钢球水平出射 + 25Hz 频闪相机 3D 轨迹虚影留痕',
    principle: 'x = v₀t，y = ½gt² 运动合成与分解',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_PROJECTILE
  },
  {
    id: 'exp-06-centripetal',
    index: 6,
    title: '探究向心力大小与半径、角速度、质量的关系',
    module: '必修2',
    discipline: '力学',
    summary: '双变速塔轮向心力演示器旋转与标尺实时读数',
    principle: 'F = mω²r 控制变量定量验证',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_CENTRIPETAL
  },
  {
    id: 'exp-07-mechanical-energy',
    index: 7,
    title: '验证机械能守恒定律',
    module: '必修2',
    discipline: '力学',
    summary: '铁架台高位竖直打点计时器 + 200g 重锤自由落体可取出纸带',
    principle: 'mgh = ½mv²（50Hz 自由落体实时打点与取纸测量）',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_MECHANICAL_ENERGY
  },
  {
    id: 'exp-08-capacitor',
    index: 8,
    title: '观察电容器的充、放电现象',
    module: '必修3',
    discipline: '电学',
    summary: '单刀双掷开关切换 RC 充放电，电压表与双向灵敏电流计实时联动',
    principle: 'Q = CU，时间常数 τ = RC 指数充放电与正反向电流脉冲',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_CAPACITOR_RC
  },
  {
    id: 'exp-09-resistivity',
    index: 9,
    title: '长度的测量及其测量工具的选用 · 测金属丝电阻率',
    module: '必修3',
    discipline: '电学',
    summary: '螺旋测微器 + 刻度尺 + 镍铬金属丝伏安法电路测电阻率 ρ',
    principle: 'R = U/I，ρ = R·πd² / (4L)（直通 MNA 实时电学求解）',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_VOLT_AMPERE
  },
  {
    id: 'exp-10-multimeter',
    index: 10,
    title: '用多用电表测量电学中的物理量',
    module: '必修3',
    discipline: '电学',
    summary: '多用电表直点旋钮切换 Ω/DCV/DCA，实测定值电阻与二极管正反偏',
    principle: '欧姆档内置电池闭合回路测量电阻与二极管单向导电性',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_MULTIMETER
  },
  {
    id: 'exp-11-emf-internal-r',
    index: 11,
    title: '测量电源的电动势和内阻',
    module: '必修3',
    discipline: '电学',
    summary: '伏安法调滑动变阻器测多组路端电压 U 与电流 I',
    principle: '闭合电路欧姆定律 U = E − I·r',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_EMF_INTERNAL_R
  },
  {
    id: 'exp-12-momentum',
    index: 12,
    title: '验证动量守恒定律',
    module: '选必1',
    discipline: '力学',
    summary: '气垫导轨双滑块弹性碰撞 + 双跨轨光电门毫秒测速 + 电子天平',
    principle: 'm₁v₁ + m₂v₂ = m₁v₁′ + m₂v₂′（实时 1D 弹性碰撞动力学）',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_MOMENTUM
  },
  {
    id: 'exp-13-pendulum',
    index: 13,
    title: '用单摆测量重力加速度的大小',
    module: '选必1',
    discipline: '力学',
    summary: '铁架台悬挂单摆（支持鼠标/触屏直拖起摆）+ 秒表 + 游标卡尺',
    principle: 'T = 2π√(L/g) 测定当地重力加速度 g',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_PENDULUM
  },
  {
    id: 'exp-14-refraction',
    index: 14,
    title: '测量玻璃的折射率',
    module: '选必1',
    discipline: '光学',
    summary: '暗室单色激光入射矩形玻璃砖 + 4 枚插针法定位大头针',
    principle: '斯涅尔折射定律 n = sinθ₁ / sinθ₂',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_GLASS_REFRACTION
  },
  {
    id: 'exp-15-double-slit',
    index: 15,
    title: '用双缝干涉实验测量光的波长',
    module: '选必1',
    discipline: '光学',
    summary: '光具座共轴单色光源 + 双缝挡板 + 3D 实时干涉明暗条纹光屏 + 测量头',
    principle: 'Δx = (L/d)·λ（改变波长或屏距实时更新条纹间距）',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_DOUBLE_SLIT
  },
  {
    id: 'exp-16-lenz-law',
    index: 16,
    title: '探究影响感应电流方向的因素',
    module: '选必2',
    discipline: '电学',
    summary: '拖动条形磁铁插入/拔出带铁芯螺线管并旋转对调 N/S 极观察 G 表偏转',
    principle: '楞次定律：感应电流磁场总是阻碍原磁通量变化',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_LENZ_LAW
  },
  {
    id: 'exp-17-transformer',
    index: 17,
    title: '探究变压器原、副线圈电压与匝数的关系',
    module: '选必2',
    discipline: '电学',
    summary: '6V 交流信号源驱动可拆变压器，双电压表实时显示 U₁ 与 U₂',
    principle: '理想变压比 U₁ / U₂ = n₁ / n₂',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_TRANSFORMER
  },
  {
    id: 'exp-18-sensor-control',
    index: 18,
    title: '利用传感器制作简单的自动控制装置',
    module: '选必2',
    discipline: '电学',
    summary: '水浴加热 NTC 热敏电阻自动吸合电磁继电器点亮高温警示灯',
    principle: '热敏电阻随温度指数降阻触发继电器常开触点自动闭合',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_SENSOR_CONTROL
  },
  {
    id: 'exp-19-oil-film',
    index: 19,
    title: '用油膜法估测油酸分子的大小',
    module: '选必3',
    discipline: '热学',
    summary: '浅水盘痱子粉油酸单分子油膜 + 透明 1cm 方格板数格估算分子直径',
    principle: '单分子油膜厚度 d = V / S（nm 级分子直径估算）',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_OIL_FILM
  },
  {
    id: 'exp-20-boyle-law',
    index: 20,
    title: '探究等温情况下一定质量气体压强与体积的关系',
    module: '选必3',
    discipline: '热学',
    summary: '直接推拉 3D 密封注射器活塞，DIS 压强传感器数码管实时联动',
    principle: '玻意耳定律 PV = 常量（等温压缩/膨胀实时耦合）',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_BOYLE_LAW
  },
  {
    id: 'exp-21-photoelectric',
    index: 21,
    title: '探究光电效应的规律',
    module: '选必3',
    discipline: '近代物理',
    summary: '365nm 单色光照射光电管 + 分压反向电压回路实测遏止电压 Uc 归零点',
    principle: '爱因斯坦光电效应方程 eUc = hν − W₀',
    status: 'playable',
    phaseLabel: '已可运行',
    document: PRESET_PHOTOELECTRIC
  }
]

export const PLAYABLE_PRESETS = MANDATORY_EXPERIMENTS_21.filter(
  (item): item is ExperimentCatalogItem & { document: SceneDocument } =>
    item.status === 'playable' && Boolean(item.document)
)
