// Single registry of project stages.
// Add future stages (architecture, verification/tests, etc.) here: each stage automatically renders
// a summary card and contributes prioritized items to "What should I do next?".
(() => {
const { fmtNum, count } = window.OverviewUI;
const { groupByDoc } = window.OverviewModel;

function needHeading(n) {
  const num = n.number || n.name || 'User need';
  const name = n.name?.trim();
  const text = n.text?.trim();
  return name && name !== num && name !== text ? `${num} ${name}` : num;
}

function sampleNumbers(items, max = 3) {
  const head = items.slice(0, max).map(r => r.number || r.name || 'Item').join(', ');
  return items.length > max ? `${head} + ${fmtNum(items.length - max)} more` : head;
}

const STAGES = [
  {
    id: 'needs',
    title: 'User needs',
    assess(ctx) {
      const total = ctx.needs.length, covered = ctx.coveredCount, missing = ctx.uncovered.length;
      if (!total) {
        return {
          stat: 'No user needs yet',
          statusClass: 'warn',
          detail: 'Start by writing what stakeholders need from the system.',
          ratio: 0,
        };
      }
      return {
        stat: `${fmtNum(covered)} of ${fmtNum(total)} ${total === 1 ? 'need has' : 'needs have'} a requirement`,
        statusClass: missing ? 'warn' : 'good',
        detail: missing ? `${count(missing, 'need')} still missing a requirement` : 'Every user need has at least one requirement',
        ratio: covered / total,
      };
    },
    nextSteps(ctx, nav) {
      if (!ctx.needs.length) {
        return [{
          title: 'Add your first user need',
          note: 'Every stakeholder requirement traces back to a user need.',
          btnLabel: 'Write user needs',
          primary: true,
          action: () => nav.openWrite({ action: 'addneed', undoc: ctx.view.needs.docs.at(-1)?.id ?? 'new' }),
        }];
      }
      if (!ctx.reqs.length && !ctx.coveredCount) {
        const first = ctx.uncovered[0];
        return [{
          title: `Write your first requirement for ${needHeading(first)}`,
          note: first.text,
          btnLabel: 'Write requirement',
          ariaLabel: `Write requirement for ${first.number || first.name || 'first user need'}`,
          primary: true,
          action: () => nav.writeForNeed(first),
        }];
      }
      if (!ctx.uncovered.length) return [];
      const docIssueCount = groupByDoc(ctx.unlinked).length + groupByDoc(ctx.failing).length;
      const take = docIssueCount > 2 ? 2 : 3;
      const steps = ctx.uncovered.slice(0, take).map((n, i) => ({
        title: `Write a requirement for ${needHeading(n)}`,
        note: n.text,
        btnLabel: 'Write requirement',
        ariaLabel: `Write requirement for ${n.number || n.name || 'user need'}`,
        primary: i === 0,
        action: () => nav.writeForNeed(n),
      }));
      if (ctx.uncovered.length > take) {
        const rem = ctx.uncovered.length - take;
        steps.push({
          title: `Cover the remaining ${count(rem, 'user need')}`,
          note: 'Review the uncovered list below or open the writing page.',
          btnLabel: 'Show uncovered needs',
          action: () => nav.jumpTo('grp-uncovered'),
        });
      }
      return steps;
    },
  },
  {
    id: 'requirements',
    title: 'Stakeholder requirements',
    assess(ctx) {
      const total = ctx.reqs.length, unlinked = ctx.unlinked.length, failing = ctx.failing.length;
      if (!total) {
        return {
          stat: 'No requirements yet',
          statusClass: ctx.needs.length ? 'warn' : 'quiet',
          detail: ctx.needs.length ? 'Write requirements linked to your user needs.' : 'Add user needs first, then derive requirements from them.',
          ratio: 0,
        };
      }
      const issues = [];
      if (unlinked) issues.push(`${count(unlinked, 'requirement')} with no user need`);
      if (failing) issues.push(`${count(failing, 'requirement')} failing wording checks`);
      const badIds = new Set();
      for (const r of ctx.unlinked) badIds.add(r.id);
      for (const r of ctx.failing) badIds.add(r.id);
      return {
        stat: count(total, 'requirement'),
        statusClass: failing ? 'bad' : unlinked ? 'warn' : 'good',
        detail: issues.length ? issues.join(' · ') : 'All linked and passing wording checks',
        ratio: (total - badIds.size) / total,
      };
    },
    nextSteps(ctx, nav) {
      if (!ctx.reqs.length) return [];
      const steps = [];
      for (const g of groupByDoc(ctx.unlinked)) {
        steps.push({
          title: `Link ${count(g.items.length, 'requirement')} to a user need in ${g.docNumber}`,
          note: sampleNumbers(g.items),
          btnLabel: `Open ${g.docNumber} in Innoslate`,
          action: () => nav.openDoc(g.docId),
        });
      }
      for (const g of groupByDoc(ctx.failing)) {
        steps.push({
          title: `Fix wording in ${count(g.items.length, 'requirement')} in ${g.docNumber}`,
          note: sampleNumbers(g.items),
          btnLabel: `Open ${g.docNumber} in Innoslate`,
          action: () => nav.openDoc(g.docId),
        });
      }
      return steps;
    },
  },
];

/* The later stages all work the same way: how many items of the stage before are answered, and what to do about the first one that is not. */
const { CHAIN, KINDS, sayStep } = window.Chain;
STAGES.push(...CHAIN.slice(2).map(kind => ({
  id: kind,
  title: KINDS[kind].title,
  assess({ g }) {
    const s = g.overall().find(s => s.kind === kind), rest = [s.failed.length ? `${count(s.failed.length, 'test')} failed` : '', s.open.length ? `${count(s.open.length, 'result')} still open` : ''].filter(Boolean).join(', ');
    return { stat: count(g.lists[kind].length, KINDS[kind].one, KINDS[kind].many), statusClass: { done: 'good', failed: 'bad', part: 'warn', none: 'warn' }[s.state] ?? 'quiet', detail: s.state === 'waiting' ? 'The step before this one comes first' : [sayStep(s), rest].filter(Boolean).join('. '), ratio: s.want ? (s.have - (s.have === s.want && s.open.length ? .1 : 0)) / s.want : 0 };
  },
  nextSteps({ g }, nav) {
    const s = g.overall().find(s => s.kind === kind), first = s.missing[0];
    if (s.failed.length) return [{ title: `Look at ${s.failed[0].number || s.failed[0].name}, which failed`, note: g.attr(s.failed[0], 'Actual Result'), btnLabel: 'Open test', action: () => nav.edit(s.failed[0]) }];
    if (!first) return [];
    const what = kind === 'functions' ? 'function' : KINDS[kind].one;
    return [{ title: `Add a ${what} for ${needHeading(first)}`, note: s.missing.length > 1 ? `${fmtNum(s.missing.length)} are waiting for one.` : '', btnLabel: `Add ${what}`, action: () => nav.create(kind, [first]) }];
  },
})));

window.OverviewStages = STAGES;
})();
