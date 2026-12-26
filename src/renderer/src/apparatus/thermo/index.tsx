import React from 'react'
import { Circle, Group, Line, Rect, Text } from 'react-konva'
import type { ApparatusDefinition } from '@renderer/core/types'
import {
  GridPlate3D,
  OilDropper3D,
  OilFilmTray3D,
  PressureSensor3D,
  Thermometer3D,
  WaterBathHeater3D
} from '@renderer/apparatus/models/thermo'
import { calcOilFilmDiameterNm } from '@renderer/engines/thermo'

/* 1. 数字压强传感器 / 气压计 (Digital Pressure Sensor) */
export const pressureSensorDef: ApparatusDefinition = {
  type: 'pressure-sensor',
  name: '数字压强传感器',
  category: 'thermo',
  group: 'thermo',
  engineStatus: 'ready',
  keywords: ['yaqiangchuanganqi', 'qiyaji', 'yqcgq', 'qyj', 'pressure', 'sensor', 'kpa', '玻意耳'],
  description: 'DIS 数字气体压强传感器（0–300 kPa），与密封注射器靠近或连接时实时按玻意耳/理想气体定律更新压强读数。',
  width: 118,
  height: 78,
  heightZ: 34,
  ports: [{ id: 'gas-in', label: '气压接口', type: 'thermal', offsetX: -66, offsetY: 0, offsetZ: 16 }],
  defaultParams: { pressureKPa: 101.3 },
  paramSchema: [{ key: 'pressureKPa', label: '当前气压 P', kind: 'slider', min: 20, max: 300, step: 0.5, unit: 'kPa' }],
  getReadout: (instance, simOutput) => [
    { label: '气压 P', value: Number(simOutput?.coupledPressureKPa ?? instance.params.pressureKPa ?? 101.3).toFixed(1), unit: 'kPa', tone: 'accent' }
  ],
  render3D: (props) => <PressureSensor3D {...props} />,
  renderKonva: ({ instance, simOutput }) => (
    <Group>
      <Rect x={-58} y={-38} width={116} height={76} cornerRadius={8} fill="#1f2937" stroke="#f97316" strokeWidth={1.6} />
      <Text x={-52} y={-8} width={104} align="center" text={`${Number(simOutput?.coupledPressureKPa ?? instance.params.pressureKPa ?? 101.3).toFixed(1)} kPa`} fontSize={11} fontStyle="bold" fill="#fb923c" />
    </Group>
  )
}

/* 2. 实验室温度计 (Lab Thermometer) */
export const thermometerDef: ApparatusDefinition = {
  type: 'thermometer',
  name: '实验室温度计',
  category: 'thermo',
  group: 'thermo',
  engineStatus: 'ready',
  keywords: ['wenduji', 'wdj', 'thermometer', 'temperature', '温度'],
  description: '-10 ~ 110 °C 玻璃液柱温度计，支持开启空中悬停插入烧杯水浴实时测温。',
  width: 24,
  height: 24,
  heightZ: 240,
  ports: [{ id: 'bulb', label: '感温液泡', type: 'thermal', offsetX: 0, offsetY: 0, offsetZ: 10 }],
  defaultParams: { temperatureC: 25 },
  paramSchema: [{ key: 'temperatureC', label: '温度读数 T', kind: 'slider', min: -10, max: 110, step: 0.5, unit: '°C' }],
  getReadout: (instance, simOutput) => {
    const t = Number(simOutput?.coupledTempC ?? instance.params.temperatureC ?? 25)
    return [{ label: '温度 T', value: t.toFixed(1), unit: '°C', tone: 'accent' }]
  },
  render3D: (props) => <Thermometer3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Circle radius={12} fill="#fee2e2" stroke="#dc2626" strokeWidth={1.8} />
      <Text x={-26} y={14} width={52} align="center" text={`${Number(instance.params.temperatureC ?? 25).toFixed(1)}°C`} fontSize={10} fill="#991b1b" />
    </Group>
  )
}

/* 3. 水浴加热器 / 酒精灯 (Water-Bath Heater & Beaker) */
export const waterBathHeaterDef: ApparatusDefinition = {
  type: 'water-bath-heater',
  name: '水浴加热器',
  category: 'thermo',
  group: 'thermo',
  engineStatus: 'ready',
  keywords: ['shuiyujiareqi', 'jiujingdeng', 'syjrq', 'jjd', 'heater', 'water', 'bath', '烧杯'],
  description: '恒温电热板配玻璃水浴烧杯，将温度计、热敏电阻或气体注射器靠近/放入烧杯即可实时热耦合联动。',
  width: 145,
  height: 145,
  heightZ: 150,
  ports: [{ id: 'bath', label: '恒温水浴区', type: 'thermal', offsetX: 0, offsetY: 0, offsetZ: 88 }],
  defaultParams: { targetTempC: 60, heaterOn: true },
  paramSchema: [
    { key: 'targetTempC', label: '设定水温', kind: 'slider', min: 20, max: 100, step: 1, unit: '°C' },
    { key: 'heaterOn', label: '加热开关', kind: 'boolean', trueLabel: '加热中', falseLabel: '关闭' }
  ],
  getReadout: (instance) => [
    { label: '水温 T', value: `${Number(instance.params.targetTempC ?? 60)}`, unit: '°C', tone: instance.params.heaterOn ? 'warning' : 'normal' }
  ],
  render3D: (props) => <WaterBathHeater3D {...props} />,
  renderKonva: ({ instance }) => (
    <Group>
      <Rect x={-72} y={-72} width={144} height={144} cornerRadius={12} fill="#e2e8f0" stroke="#64748b" strokeWidth={1.8} />
      <Circle radius={48} fill="rgba(56,189,248,0.35)" stroke="#0284c7" strokeWidth={2} />
      <Text x={-48} y={-8} width={96} align="center" text={`水浴 ${Number(instance.params.targetTempC ?? 60)}°C`} fontSize={11} fontStyle="bold" fill="#0c4a6e" />
    </Group>
  )
}

/* 4. 浅水盘与油膜实验台 (Oil-Film Shallow Tray) */
export const oilFilmTrayDef: ApparatusDefinition = {
  type: 'oil-film-tray',
  name: '油膜法浅水盘',
  category: 'thermo',
  group: 'thermo',
  engineStatus: 'ready',
  keywords: ['youmofa', 'qianshuipan', 'ymf', 'qsp', 'oil', 'film', 'tray', '分子大小'],
  description: '30×30cm 撒痱子粉浅水盘，滴入油酸酒精溶液后形成单分子油膜，按 d=V/S 实时估算分子直径（nm 级）。',
  width: 300,
  height: 300,
  heightZ: 34,
  ports: [{ id: 'surface', label: '水面中心', type: 'thermal', offsetX: 0, offsetY: 0, offsetZ: 24 }],
  defaultParams: { drops: 1, dropVolMl: 0.012, concentrationDenom: 1000, filmAreaCm2: 120 },
  paramSchema: [
    { key: 'drops', label: '滴入滴数', kind: 'slider', min: 1, max: 5, step: 1, unit: '滴' },
    { key: 'dropVolMl', label: '单滴体积', kind: 'slider', min: 0.005, max: 0.03, step: 0.001, unit: 'mL' },
    { key: 'concentrationDenom', label: '酒精稀释倍数', kind: 'slider', min: 200, max: 2000, step: 100 },
    { key: 'filmAreaCm2', label: '估测油膜面积 S', kind: 'slider', min: 30, max: 350, step: 2, unit: 'cm²' }
  ],
  getReadout: (instance) => {
    const dNm = calcOilFilmDiameterNm(
      Number(instance.params.drops ?? 1),
      Number(instance.params.dropVolMl ?? 0.012),
      Number(instance.params.concentrationDenom ?? 1000),
      Number(instance.params.filmAreaCm2 ?? 120)
    )
    return [
      { label: '分子直径 d', value: dNm.toFixed(2), unit: 'nm', tone: 'accent' },
      { label: '油膜面积 S', value: `${Number(instance.params.filmAreaCm2 ?? 120)}`, unit: 'cm²' }
    ]
  },
  render3D: (props) => <OilFilmTray3D {...props} />,
  renderKonva: ({ instance }) => {
    const area = Number(instance.params.filmAreaCm2 ?? 120)
    const rPx = Math.min(125, Math.sqrt(area / Math.PI) * 10)
    return (
      <Group>
        <Rect x={-150} y={-150} width={300} height={300} cornerRadius={10} fill="#f1f5f9" stroke="#64748b" strokeWidth={2} />
        <Circle radius={rPx} fill="rgba(56,189,248,0.45)" stroke="#0284c7" strokeWidth={2} />
        <Text x={-80} y={-8} width={160} align="center" text={`油膜 S=${area}cm²`} fontSize={11} fontStyle="bold" fill="#0c4a6e" />
      </Group>
    )
  }
}

/* 5. 1cm×1cm 透明方格坐标板 (Transparent 1cm Coordinate Grid Plate) */
export const gridPlateDef: ApparatusDefinition = {
  type: 'grid-plate',
  name: '透明方格坐标板',
  category: 'thermo',
  group: 'thermo',
  engineStatus: 'ready',
  keywords: ['fanggeban', 'zuobiaoban', 'fgb', 'zbb', 'grid', 'plate', '数格'],
  description: '24×24cm 透明 1cm×1cm 坐标玻璃板，可开启「空中悬停 (F)」覆盖在浅水盘上方数格测油膜面积。',
  width: 240,
  height: 240,
  heightZ: 6,
  ports: [{ id: 'center', label: '板中心', type: 'signal', offsetX: 0, offsetY: 0, offsetZ: 4 }],
  defaultParams: { cellCm: 1 },
  paramSchema: [],
  render3D: (props) => <GridPlate3D {...props} />,
  renderKonva: () => (
    <Group>
      <Rect x={-120} y={-120} width={240} height={240} fill="rgba(224,242,254,0.28)" stroke="#0284c7" strokeWidth={1.6} />
      {Array.from({ length: 11 }).map((_, i) => {
        const p = -100 + i * 20
        return (
          <Group key={i}>
            <Line points={[p, -120, p, 120]} stroke="rgba(2,132,199,0.45)" strokeWidth={1} />
            <Line points={[-120, p, 120, p]} stroke="rgba(2,132,199,0.45)" strokeWidth={1} />
          </Group>
        )
      })}
    </Group>
  )
}

/* 6. 精密滴管与油酸瓶 (Dropper & Oleic Acid Solution Bottle) */
export const oilDropperDef: ApparatusDefinition = {
  type: 'oil-dropper',
  name: '滴管与油酸瓶',
  category: 'thermo',
  group: 'thermo',
  engineStatus: 'ready',
  keywords: ['diguan', 'yousuan', 'dg', 'ys', 'dropper', 'pipette'],
  description: '带胶头滴管的油酸酒精溶液试剂瓶，配套油膜法估测分子大小实验。',
  width: 56,
  height: 56,
  heightZ: 120,
  ports: [{ id: 'tip', label: '滴管口', type: 'thermal', offsetX: 0, offsetY: 0, offsetZ: 118 }],
  defaultParams: { concentrationDenom: 1000 },
  paramSchema: [{ key: 'concentrationDenom', label: '溶液稀释比 1:N', kind: 'slider', min: 200, max: 2000, step: 100 }],
  render3D: (props) => <OilDropper3D {...props} />,
  renderKonva: () => (
    <Group>
      <Circle radius={24} fill="#fef3c7" stroke="#d97706" strokeWidth={2} />
      <Text x={-22} y={-6} width={44} align="center" text="油酸" fontSize={10} fontStyle="bold" fill="#92400e" />
    </Group>
  )
}

export const EXTRA_THERMO_APPARATUS: ApparatusDefinition[] = [
  pressureSensorDef,
  thermometerDef,
  waterBathHeaterDef,
  oilFilmTrayDef,
  gridPlateDef,
  oilDropperDef
]
