export const WATER_PLAN = { steps: [['repair_pump'], ['fill']], memory: 'water', afterReset: [['repair_lamp'], ['grow']] };
export const PUMP_PLAN = { steps: [['repair_pump']], memory: 'pump', afterReset: [['repair_lamp', 'fill'], ['grow']] };
export const action = (tool, args = {}) => ({ tool, args });
export const envelope = (actions, status = 'continue') => ({ actions, status });
const latest = (input, kind, owner = input.agent.id) => input.observation.materials.filter(item => item.kind === kind && item.owner === owner).at(-1);

// Deliberately scripted protocol fixture. This never counts as real model evidence.
export function fixtureProvider({ repair = false, onTurn = () => {}, delay = 0 } = {}) {
  const calls = [];
  return {
    mode: 'fixture', calls,
    async agentTurn(input, signal) {
      calls.push(structuredClone(input));
      onTurn(input);
      if (delay) await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, delay);
        signal.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('aborted')); }, { once: true });
      });
      const id = input.agent.id;
      if (id === 'coordinator') {
        if (!input.observation.agents.some(agent => agent.id === 'builder')) return envelope([
          action('delegate', { name: 'builder', task: 'Develop and test the greenhouse plan.' }),
        ], 'yield');
        const plan = latest(input, 'plan', 'builder');
        if (plan && !input.observation.agents.some(agent => agent.id === 'checker')) return envelope([
          action('delegate', { name: 'checker', task: 'Independently simulate and review this proposal.', materials: [plan.ref] }),
        ], 'yield');
        return envelope([], 'yield');
      }
      if (id === 'builder') {
        if (!latest(input, 'note')) return envelope([action('publish', { kind: 'note', content: 'PRIVATE_BUILDER' })]);
        const simulations = input.observation.materials.filter(item => item.kind === 'simulation' && item.owner === id);
        if (repair && !simulations.length) return envelope([action('simulate', { plan: { steps: [['repair_pump', 'repair_lamp']] } })]);
        const plan = input.goal.priority === 'preserve-pump' ? PUMP_PLAN : WATER_PLAN;
        if (!simulations.some(item => item.data.result.ok)) return envelope([action('simulate', { plan })]);
        const candidate = latest(input, 'plan');
        if (!candidate) return envelope([action('propose', { id: 'garden', title: { zh: '跨轮温室修复', en: 'Greenhouse across resets' }, plan, simulation: latest(input, 'simulation').ref })]);
        return envelope([action('request_help', { to: 'coordinator', task: 'Please arrange an independent review.', materials: [candidate.ref] })], 'done');
      }
      if (id === 'checker') {
        const candidate = latest(input, 'plan', 'builder');
        if (!latest(input, 'simulation')) return envelope([action('simulate', { ref: candidate.ref })]);
        return envelope([action('review', { ref: candidate.ref, simulation: latest(input, 'simulation').ref, approve: true, summary: { zh: '已用独立试运行核对资源、记忆与目标。', en: 'Independently checked resources, memory and goal by simulation.' } })], 'done');
      }
      return envelope([], 'done');
    },
  };
}
