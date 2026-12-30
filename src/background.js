/* Background service worker: keeps the focus-mode block rules in sync. */

const RULE_START = 1000;
const RULE_COUNT = 200;
const ALARM = 'focus-end';

const ruleIds = () => Array.from({ length: RULE_COUNT }, (_, index) => RULE_START + index);

const clearRules = () => chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: ruleIds() });

/* Block the listed domains while the timer runs (endAt in the future). */
const applyFocus = async ({ blocked, endAt }) => {
  const domains = Array.isArray(blocked)
    ? blocked.filter(domain => typeof domain === 'string' && domain).slice(0, RULE_COUNT)
    : [];
  const active = typeof endAt === 'number' && endAt > Date.now() && domains.length > 0;

  await clearRules();
  if (active) {
    const rules = domains.map((domain, index) => ({
      id: RULE_START + index,
      priority: 1,
      action: { type: 'block' },
      condition: {
        requestDomains: [domain],
        resourceTypes: ['main_frame', 'sub_frame']
      }
    }));
    await chrome.declarativeNetRequest.updateDynamicRules({ addRules: rules });
    await chrome.alarms.create(ALARM, { when: endAt });
  } else {
    await chrome.alarms.clear(ALARM);
  }
  return active;
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'focus:sync') return false;
  applyFocus(message).then(
    active => sendResponse({ ok: true, active }),
    error => sendResponse({ ok: false, error: String(error) })
  );
  return true;
});

/* If the timer ends while no home tab is open, still remove the rules. */
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name !== ALARM) return;
  clearRules().catch(() => {});
});
