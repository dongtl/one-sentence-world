// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Fixed original overlays only; never execute model-produced SVG/code.
import { copyFor } from './swarm-copy.mjs';
export function renderSwarmScene(host, world, locale) {
  const t = copyFor(locale);
  host.innerHTML = `<div class="greenhouse-art" aria-hidden="true">
    <img src="/app/web/swarm-art/greenhouse.svg" alt="" draggable="false">
    <svg viewBox="0 0 900 480" class="scene-overlay">
      <rect x="534" y="212" width="16" height="75" rx="4" fill="#132b27"/>
      <rect x="537" y="${world.water ? 215 : 278}" width="10" height="${world.water ? 69 : 6}" rx="3" fill="${world.water ? '#91DAE1' : '#46634e'}"/>
      ${world.lamp ? '<path d="M420 160 L371 342 L561 342 L512 160Z" fill="#e5eca7" opacity=".13"/>' : ''}
      <circle cx="243" cy="313" r="11" fill="${world.pump ? '#d4f5b8' : '#bc8d5c'}" stroke="#1b3327" stroke-width="5"/>
      ${world.bloom ? '<g transform="translate(474 302)"><path d="M0 27V-23M0 9Q-34-9-22 21M0 19Q30-1 26 22" fill="none" stroke="#c8efae" stroke-width="5" stroke-linecap="round"/><g fill="#eac7a5"><ellipse cy="-32" rx="10" ry="19"/><ellipse cx="-15" cy="-22" rx="19" ry="10"/><ellipse cx="15" cy="-22" rx="19" ry="10"/><ellipse cy="-10" rx="10" ry="17"/></g><circle cy="-22" r="9" fill="#e3b269"/></g>' : ''}
    </svg></div>
    <div class="facility-list">
      <button type="button" class="facility facility-pump ${world.pump ? 'is-ready' : ''}" data-facility="pump"><span class="facility-number">01</span><strong>${t('pump')}</strong><span>${t(world.pump ? 'working' : 'broken')}</span><small>${t('material')} −2</small></button>
      <button type="button" class="facility facility-water ${world.water ? 'is-ready' : ''}" data-facility="water"><span class="facility-number">02</span><strong>${t('water')}</strong><span>${t(world.water ? 'full' : 'empty')} · ${world.water}/3</span><small>${t('power')} −1</small></button>
      <button type="button" class="facility facility-lamp ${world.lamp ? 'is-ready' : ''}" data-facility="lamp"><span class="facility-number">03</span><strong>${t('lamp')}</strong><span>${t(world.lamp ? 'working' : 'broken')}</span><small>${t('material')} −2</small></button>
      <button type="button" class="facility facility-bloom ${world.bloom ? 'is-ready' : ''}" data-facility="bloom"><span class="facility-number">04</span><strong>${t('bloom')}</strong><span>${t(world.bloom ? 'flower' : 'seedling')}</span><small>${t('power')} −2</small></button>
    </div>`;
}
