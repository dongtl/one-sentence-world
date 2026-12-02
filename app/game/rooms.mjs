// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { validateRoom, validateCarriedFact } from './schema.mjs';

export function generationPlan({ protocolVersion = 1, index, remembered, library = {} }) {
  if (![1, 2].includes(protocolVersion)) throw new Error('不支持这个生成协议版本');
  const fact = validateCarriedFact(remembered);
  if (protocolVersion === 1) {
    if (fact.version === 2) throw new Error('装置事实需要使用新版生成协议');
    const plan = draftPlan(index, fact, library);
    return { ...plan, generic: false, requireNewAsset: plan.assetMode === 'new' };
  }
  if (fact.version !== 2) throw new Error('新版协议需要完整的事实定义');
  if (index === 1 && fact.definition.type === 'resource' && fact.value === 3) {
    const plan = draftPlan(index, {field: fact.definition.field, value: fact.value}, library);
    return { ...plan, generic: false, requireNewAsset: plan.assetMode === 'new' };
  }
  return { technique: 'generated', assetMode: null, generic: true, requireNewAsset: index === 1 };
}

const BASE = [
  '#########',
  '#...#...#',
  '#...#...#',
  '#.......#',
  '#...#...#',
  '#...#...#',
  '#########'
];
const FROST_GRID = [...BASE.slice(0, 3), '#..~~~..#', ...BASE.slice(4)];
export const ROOM_NAMES = {
  generated: '事实接力间',
  greenhouse: '温室',
  circuit: '配电室',
  pressure: '回流泵站',
  frost: '冷却廊',
  bridge: '浮桥渠',
  switchyard: '配电室'
};

const OPENING_BRANCHES = {
  water: { technique: 'bridge', label: '浮桥渠', description: '用带来的水升起浮桥，趁桥落下前过水。' },
  power: { technique: 'switchyard', label: '配电室', description: '用带来的电在 A、B 两条线路间切换。' }
};

export function openingBranch(index, fact) {
  return index === 1 && fact?.value === 3 ? OPENING_BRANCHES[fact.field] : null;
}

export function draftPlan(index, fact, library = {}) {
  const opening = openingBranch(index, fact);
  if (opening) return { technique: opening.technique, assetMode: opening.technique === 'bridge' ? 'new' : null };
  if (index >= 4 && index % 4 === 0) return { technique: 'bridge', assetMode: 'new' };
  if (index >= 2 && index % 4 === 2 && Object.values(library).some(asset => asset.role === 'bridge')) {
    return { technique: 'bridge', assetMode: 'reused' };
  }
  return { technique: null, assetMode: null };
}

function prop(id, kind, at, label, hint, actions = []) {
  return { id, kind, at, label, hint, actions };
}

function when(...conditions) {
  return conditions;
}

function change(conditions, set, text, add = {}) {
  return { when: conditions, set, add, text };
}

export const greenhouse = validateRoom({
  schemaVersion: 2,
  id: 'greenhouse', technique: 'greenhouse', title: '最后一株幼苗',
  intro: '用水泵灌满水箱。电量耗尽后，用一句话保住水位，再点亮育苗灯。',
  grid: [
    '#########',
    '#.......#',
    '#..#....#',
    '#..#....#',
    '#.......#',
    '#.......#',
    '#########'
  ],
  start: [1, 4],
  exit: { at: [7, 3], when: [['bloom', '=', 1]], hint: '让幼苗开花，出口才会开启' },
  fields: { water: { start: 0, max: 3 }, power: { start: 3, max: 3 }, bloom: { start: 0, max: 1 } },
  objects: [
    prop('pump', 'pump', [2, 2], '灌水泵', '灌水需要电量。它会用完整块电池。', [
      change(when(['power', '>=', 1], ['water', '<=', 2]), { water: 3, power: 0 },
        '水箱灌满了，电池已耗尽。现在可以写下水箱的事实。')
    ]),
    prop('tank', 'tank', [4, 2], '水箱', '水位可以作为一句记忆跨过重置。'),
    prop('battery', 'battery', [1, 5], '电池', '重置会将电池恢复到这一关的初始电量。'),
    prop('lamp', 'lamp', [6, 2], '育苗灯', '需要满水箱和可用电量。', [
      change(when(['water', '=', 3], ['power', '>=', 1], ['bloom', '=', 0]), { bloom: 1 },
        '育苗灯亮了。花已经打开，前往出口。')
    ]),
    { ...prop('flower', 'plant', [6, 4], '幼苗', '同时得到水和光时会开花。'), stateField: 'bloom' }
  ],
  memoryFacts: [{
    id: 'greenhouse_bloom', subjectId: 'last_seedling', property: 'blooming', field: 'bloom',
    objectId: 'flower', type: 'boolean', max: 1, label: '幼苗开花状态',
    statements: ['这株幼苗还没开花', '这株幼苗已经开花']
  }]
});

function randomizer(seed) {
  let next = seed >>> 0;
  return upper => {
    next = (Math.imul(next, 1664525) + 1013904223) >>> 0;
    return Math.floor(next / 4294967296 * upper);
  };
}

function supplies(random) {
  const sourceCells = [[1, 1], [2, 1], [1, 2]];
  const powerCells = [[1, 5], [2, 5], [3, 5]];
  return [
    prop('water_source', 'source', sourceCells[random(sourceCells.length)], '补水装置',
      '将水箱恢复至满水位。', [
        change(when(['water', '<=', 2]), { water: 3 }, '补水完成')
      ]),
    prop('hand_crank', 'crank', powerCells[random(powerCells.length)], '手摇充电器',
      '每次操作恢复一格电量。', [
        change(when(['power', '<=', 2]), {}, '电量增加一格', { power: 1 })
      ])
  ];
}

function flipRoom(room, flipX, flipY) {
  const reflect = ([x, y]) => [flipX ? room.grid[0].length - 1 - x : x, flipY ? room.grid.length - 1 - y : y];
  const rows = flipY ? [...room.grid].reverse() : [...room.grid];
  return {
    ...room,
    grid: flipX ? rows.map(row => [...row].reverse().join('')) : rows,
    start: reflect(room.start),
    exit: { ...room.exit, at: reflect(room.exit.at) },
    objects: room.objects.map(object => ({ ...object, at: reflect(object.at) }))
  };
}

function bridgeRecipe(random) {
  const bodyWidth = 29 + random(15);
  const offset = Math.floor((60 - bodyWidth) / 2);
  const beam = ['steel', 'amber', 'clay'][random(3)];
  const idleHeight = 30 + random(10);
  const raisedHeight = 8 + random(10);
  const drawing = (platform, on) => [
    ['rect', 8, 44, 44, 8, 'shadow'],
    ['rect', offset, 7, 4, 40, 'steel'],
    ['rect', offset + bodyWidth - 4, 7, 4, 40, 'steel'],
    ['rect', offset - 3, platform, bodyWidth + 6, 7, beam],
    ['rect', 25, platform + 7, 10, 4, on ? 'lime' : 'water'],
    ['ellipse', 26, 45, 8, 8, on ? 'lime' : 'amber']
  ];
  return { role: 'bridge', idle: drawing(idleHeight, false), active: drawing(raisedHeight, true) };
}

function buildBridge({ index, variant, attempt, remembered, library, assetMode, random }) {
  const reused = assetMode === 'reused'
    ? Object.entries(library).reverse().find(([, asset]) => asset.role === 'bridge')
    : null;
  const [kind, recipe] = reused ?? ['floatgate_' + variant.toString(36), bridgeRecipe(random)];
  const channel = 2 + random(3);
  const duration = 4 + random(3);
  const needWater = remembered?.field === 'water' ? Math.max(1, Math.min(2, remembered.value)) : 1;
  const needPower = remembered?.field === 'power' ? Math.max(1, Math.min(2, remembered.value)) : 0;
  const room = {
    id: 'bridge_' + index + '_' + attempt,
    technique: 'bridge',
    title: reused ? '浮桥渠 · 对岸解锁' : '浮桥渠',
    intro: '在岸边操作浮桥闸，趁桥落下前走到对岸。' + (reused ? '对岸还有一道解锁轮。' : ''),
    grid: Array.from({ length: 7 }, (_, y) => y === 0 || y === 6 ? '###########' :
      y === channel ? '#...~~~...#' : '#...###...#'),
    start: [1, 3],
    exit: { at: [9, channel], when: reused ? [['deployed', '=', 1], ['unlatched', '=', 1]] : [['deployed', '=', 1]],
      hint: reused ? '转动对岸的解锁轮后，出口才会开启' : '穿过水道，找到对岸的出口' },
    fields: {
      water: { start: remembered?.field === 'power' ? 2 : 0, max: 3 },
      power: { start: 0, max: 3 },
      deck: { start: 0, max: 6 },
      deployed: { start: 0, max: 1 }
    },
    timers: ['deck'],
    water: [['deck', '>=', 1]],
    assets: { [kind]: recipe },
    objects: [
      ...supplies(random),
      {
        ...prop('floatgate', kind, [3, channel - 1], '浮桥闸',
          '需要 ' + needWater + ' 格水' + (needPower ? '和 ' + needPower + ' 格电' : '') +
          '。站在闸旁、紧贴水道的地砖上操作。浮桥升起 ' + duration + ' 回合。',
          [change(when(['water', '>=', needWater], ['power', '>=', needPower]), { deck: duration, deployed: 1 },
            '浮桥升起了，还能撑 ' + duration + ' 回合')]),
        visualWhen: [['deck', '>=', 1]]
      }
    ]
  };
  if (reused) {
    room.fields.unlatched = { start: 0, max: 1 };
    room.objects.push(prop('latch', 'valve', [8, channel + 1], '解锁轮',
      '到达对岸后操作，打开出口。', [
        change(when(['unlatched', '=', 0]), { unlatched: 1 }, '出口解锁')
      ]));
  }
  calibrateEmpty(room, remembered);
  return room;
}

function buildSwitchyard(index, attempt, random) {
  return {
    id: 'switchyard_' + index + '_' + attempt,
    technique: 'switchyard',
    title: '配电室',
    intro: '先用 A 线抬起门闩，再换到 B 线开启出口。带来的 3 格电正好够用。',
    grid: [...BASE],
    start: [1, 3],
    exit: { at: [7, 3], when: [['exit_on', '=', 1]], hint: '抬起门闩后，用 B 线给出口送电' },
    fields: { water: { start: 0, max: 3 }, power: { start: 0, max: 3 }, route: { start: 1, max: 1 },
      released: { start: 0, max: 1 }, exit_on: { start: 0, max: 1 } },
    objects: [
      ...supplies(random).filter(object => object.id === 'hand_crank'),
      prop('selector', 'switch', [2 + random(2), 2], '线路开关', '在 A 线和 B 线之间来回切换，本身不耗电。', [
        change(when(['route', '=', 1]), { route: 0 }, '切到 A 线，可以给门闩供电'),
        change(when(['route', '=', 0]), { route: 1 }, '切到 B 线，可以给出口供电')
      ]),
      prop('latch', 'lock', [5, 2], '门闩控制器', '切到 A 线后，消耗 1 格电抬起门闩。', [
        change(when(['route', '=', 0], ['power', '>=', 1], ['released', '=', 0]),
          { released: 1 }, '门闩已抬起，再切到 B 线', { power: -1 })
      ]),
      prop('exit_relay', 'relay', [6 + random(2), 4], '出口继电器', '门闩抬起后，切到 B 线并消耗 2 格电打开出口。', [
        change(when(['route', '=', 1], ['power', '>=', 2], ['released', '=', 1], ['exit_on', '=', 0]),
          { exit_on: 1 }, '出口已通电', { power: -2 })
      ])
    ]
  };
}

function calibrateEmpty(room, remembered) {
  if (remembered?.value !== 0) return;
  const field = remembered.field;
  const isWater = field === 'water';
  room.fields[field].start = 3;
  room.fields.calibrated = { start: 0, max: 1 };
  room.exit.when.push(['calibrated', '=', 1]);
  const service = room.objects.find(object => object.id === (isWater ? 'water_source' : 'hand_crank'));
  service.hint = isWater ? '先排空水箱以校准液位传感器，之后可补水。' : '先让电池归零以校准电量表，之后可充电。';
  room.intro = (isWater ? '先在补水装置上校准空水箱。' : '先在充电器上校准空电池。') + room.intro;
  service.actions = [
    change(when(['calibrated', '=', 0], [field, '=', 0]), { calibrated: 1 }, '空载已校准'),
    change(when(['calibrated', '=', 0], [field, '>=', 1]), { [field]: 0 }, '已归零，请再次操作进行校准'),
    ...service.actions.map(action => ({ ...action, when: [...action.when, ['calibrated', '=', 1]] }))
  ];
}

export function buildDraft({ index, seed, attempt = 0, forcedTechnique, iceDuration, remembered, library = {} }) {
  const variant = (seed ^ Math.imul(index, 24317) ^ Math.imul(attempt + 1, 5591)) >>> 0;
  const random = randomizer(variant);
  const techniques = ['circuit', 'pressure', 'frost'];
  const plan = draftPlan(index, remembered, library);
  const technique = forcedTechnique ?? plan.technique ?? techniques[(index - 1) % techniques.length];
  if (technique === 'bridge' || technique === 'switchyard') {
    const draft = technique === 'bridge'
      ? buildBridge({ index, variant, attempt, remembered, library, assetMode: plan.assetMode, random })
      : buildSwitchyard(index, attempt, random);
    return flipRoom(draft, random(2) === 1, random(2) === 1);
  }
  const threshold = 1 + random(2);
  const objects = supplies(random);
  const fields = { water: { start: 0, max: 3 }, power: { start: 0, max: 3 } };
  const room = {
    id: 'room_' + index + '_' + attempt,
    technique,
    title: ROOM_NAMES[technique],
    intro: '',
    grid: [...BASE],
    start: [1, 3],
    exit: { at: [7, 3], when: [], hint: '设备任务尚未完成' },
    fields,
    objects
  };

  if (technique === 'circuit') {
    room.intro = '用水给继电器降温，再把电送到门禁。';
    room.exit.when = [['relay_on', '=', 1]];
    Object.assign(fields, { cooled: { start: 0, max: 1 }, relay_on: { start: 0, max: 1 } });
    objects.push(
      prop('cooler', 'valve', [5, 2], '冷却阀', '需要水量才能给继电器降温。', [
        change(when(['water', '>=', 1], ['cooled', '=', 0]), { cooled: 1 }, '继电器已冷却')
      ]),
      prop('relay', 'relay', [6 + random(2), 4], '出口继电器', '需要冷却完成和 ' + threshold + ' 格电量。', [
        change(when(['cooled', '=', 1], ['power', '>=', threshold], ['relay_on', '=', 0]),
          { relay_on: 1 }, '已给门禁供电')
      ]),
      prop('battery', 'battery', [3, 2], '电池组', '查看当前电量。')
    );
  } else if (technique === 'pressure') {
    room.intro = '先切到送水，再增压。带压后切回回流，打开泄压阀。';
    room.exit.when = [['released', '=', 1]];
    Object.assign(fields, {
      route: { start: 0, max: 1 }, pressure: { start: 0, max: 1 }, released: { start: 0, max: 1 }
    });
    objects.push(
      prop('routing', 'switch', [2 + random(2), 2], '水路切换阀', '在送水和回流之间切换。', [
        change(when(['route', '=', 0]), { route: 1 }, '已切到送水'),
        change(when(['route', '=', 1]), { route: 0 }, '已切到回流')
      ]),
      prop('pump', 'pump', [5, 2], '增压泵', '送水模式下，需要有水和 ' + threshold + ' 格电量。', [
        change(when(['route', '=', 1], ['water', '>=', 1], ['power', '>=', threshold], ['pressure', '=', 0]),
          { pressure: 1 }, '管路已经加压')
      ]),
      prop('release', 'valve', [6 + random(2), 4], '泄压阀', '管路有压力、处于回流模式时可以启动。', [
        change(when(['pressure', '=', 1], ['route', '=', 0], ['released', '=', 0]),
          { released: 1 }, '回流水打开了出口')
      ])
    );
  } else {
    const duration = iceDuration ?? 4 + random(3);
    room.intro = '让三格水面结冰，趁冰融化前走到岸对面。';
    room.exit.hint = '出口在水面另一侧';
    room.grid = [...FROST_GRID];
    room.water = [['ice', '>=', 1]];
    room.timers = ['ice'];
    fields.ice = { start: 0, max: 12 };
    objects.push(
      prop('freezer', 'frost', [3, 2], '冷却开关',
        '需要水和 ' + threshold + ' 格电量。冰面维持 ' + duration + ' 回合。', [
          change(when(['water', '>=', 1], ['power', '>=', threshold]),
            { ice: duration }, '冰面形成了，还剩 ' + duration + ' 回合')
        ]),
      prop('battery', 'battery', [2, 4], '电池组', '查看冷却设备所需的电量。')
    );
  }
  calibrateEmpty(room, remembered);
  return flipRoom(room, random(2) === 1, random(2) === 1);
}
