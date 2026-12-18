// Ready to pick up (11 Dec, on the Cash tab; 12 Dec moved into the Members list): every crop agreement whose draw
// window is open and not taken up, added up per member, a dot per agreement in its crop's colour. "Message members"
// gives these rows a circle to tick and a Confirm: the node texts a member whose number it holds (or the contact
// book's number, sent with the request and not stored), else sends a notification to her phone if she has them on.
import { useEffect, useRef, useState } from 'react';
import { useCropCatalogue } from '../plan/hooks';
import { useUnionOffers } from '../anchor/hooks';
import { BRING } from '../anchor/sep';
import { useUnionCash } from './hooks';
import { useUnionInfo } from '../shell/SettingsParts';
import { C, FONT, R } from '../shell/tokens';
import { InfoFooter } from '../plan/ActivePlan';
import { LANGS, useCropLang } from '../plan/cropNames';
import { ConfirmCard } from '../shell/SettingsParts';
import { MessageIcon } from '../shell/icons';

// Row backgrounds (11 Dec): covered by the cash at the office / by the brings asked / not covered (Nila tokens, a tint).
export const TONE = { ok: `${C.accent}59`, soon: `${C.gold}66`, short: `${C.coral}66` };

// When each member was last messaged from this phone (11 Dec): key → { at, how }, kept on the phone only.
const SENT_KEY = 'nila.readyNotice.sent';
const readSent = () => { try { return JSON.parse(localStorage.getItem(SENT_KEY)) || {}; } catch { return {}; } };
const ahead = (x) => Math.max(Number(x.open || 0), x.sow ? Date.parse(`${String(x.sow).slice(0, 10)}T00:00:00Z`) / 1000 : 0);

/** members: the union members list; order: '' (as listed) or 'new' (Agreements); sub, with 'new': 'newest' (default),
 *  'smallest' (small amounts first) or 'closing' (the draw window that ends first). */
export function useReadyPickup(members, api, book, order, sub) {
  // 18 Dec (lazy): read when the bar opens, no timer.
  const cash = useUnionCash({ poll: false }).data;
  const offers = useUnionOffers({ poll: false }).data || [];
  const asked = offers.filter((o) => o.kind === BRING && o.state <= 1).reduce((t, o) => t + o.inr, 0);
  const catalogue = useCropCatalogue().data?.crops;
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState({});
  const [reach, setReach] = useState(null);   // key → { how: 'sms' | 'push' | '', text }
  const [sentAt, setSentAt] = useState(readSent);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState('');
  const [more, setMore] = useState(false);   // the sort's options in the info bar (12 Dec: the newest bar replaces the other)
  const now = Date.now() / 1000;
  const colourOf = (x) => x.colour || catalogue?.find((c) => c.key === x.crop || c.name?.toLowerCase() === String(x.name || x.crop).toLowerCase())?.colour || C.accent;
  const list = (members || []).filter((m) => m.lands?.length)
    .map((m) => ({ m, xs: (m.shareList || []).filter((x) => x.state === 'ready' && x.cash > 0 && !(x.final && x.final < now)) }))
    .filter((r) => r.xs.length)
    .map((r) => ({ ...r, total: r.xs.reduce((t, x) => t + x.cash, 0), first: Math.min(...r.xs.map(ahead)),
      last: Math.min(...r.xs.map((x) => Number(x.final) || Infinity)) }))
    // 12 Dec: 'new' = the agreement that became ready last first (its window's opening, or sowing: the node lists no
    // attestation time); 'most' = smallest amounts first.
    .sort((p, q) => (order !== 'new' ? 0 : sub === 'smallest' ? p.total - q.total : sub === 'closing' ? p.last - q.last
      : Math.max(...q.xs.map(ahead)) - Math.max(...p.xs.map(ahead))));
  // 11 Dec (executive decision): added up from the top, green while the cash at the office covers it, orange while
  // the brings asked from LPs cover the rest, red beyond.
  let run = 0;
  for (const r of list) { run += r.total; r.tone = !cash ? null : run <= cash.atHand ? 'ok' : run <= cash.atHand + asked ? 'soon' : 'short'; }
  const byKey = new Map(list.map((r) => [r.m.key, r]));
  // 14 Dec (executive decision): any member with a title can be messaged, about anything; {amount} = her crop cash
  // ready (0 when none). Her name as the members list shows it (contact book, else the farm's name).
  const titled = (members || []).filter((m) => m.lands?.length);
  const item = (m) => { const r = byKey.get(m.key);
    return { name: (m.address && book?.names.get(m.address)?.name) || m.label || '',
      phone: (m.address && book?.names.get(m.address)?.phone) || '', account: m.address || '', title_id: m.titleId != null ? Number(m.titleId) : null,
      amount: r ? Math.floor(r.total) : 0,
      by: r && Number.isFinite(r.last) ? new Date(r.last * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '' }; };
  const keyOf = (it) => `${it.account}|${it.title_id}`;
  const howOf = (m) => reach?.[keyOf(item(m))]?.how || '';
  const open = async () => {
    setPicking(true); setNote(''); setMore(false); setPicked({}); setReach(null);
    try {
      const r = await api.readyNotice(titled.map(item));
      setReach(Object.fromEntries(r.items.map((x) => [keyOf(x), x])));
      if (!r.items.some((x) => x.how)) setNote('None of these members can get an SMS or an app notification.');
    } catch { setReach({}); setNote('Could not check who can get a message. Try again.'); }
  };
  const close = () => { setPicking(false); setPicked({}); setNote(''); };
  const toggle = (key) => setPicked((p) => ({ ...p, [key]: !p[key] }));
  const send = async (whenText, lang, text = '') => {
    const items = titled.filter((m) => picked[m.key]).map(item);
    setSending(true); setNote('');
    try {
      const r = await api.readyNotice(items, true, whenText, lang, text);
      const keys = Object.fromEntries(titled.map((m) => [keyOf(item(m)), m.key]));
      const next = { ...readSent() };
      for (const x of r.items) if (x.sent && keys[keyOf(x)]) next[keys[keyOf(x)]] = { at: Date.now(), how: x.how };
      try { localStorage.setItem(SENT_KEY, JSON.stringify(next)); } catch { /* shown this time only */ }
      setSentAt(next);
      const sms = r.items.filter((x) => x.sent && x.how === 'sms').length;
      const push = r.items.filter((x) => x.sent && x.how === 'push').length;
      const failed = r.items.length - sms - push;
      setNote([sms && `${sms} SMS sent`, push && `${push} notification${push > 1 ? 's' : ''} sent`, failed && `${failed} not sent`].filter(Boolean).join(', ') + '.');
      setPicking(false); setPicked({});
    } catch { setNote('Not sent. Try again.'); }
    setSending(false);
  };
  return { more, setMore, list, titled, item, byKey, colourOf, picking, picked, reach, howOf, sentAt, sending, note, setNote, open, close, toggle, send,
    count: Object.values(picked).filter(Boolean).length };
}

// The dots (15 Dec, executive decision): one line, close together (was a grid two wide).
// 14 Dec (executive decision): a tap on a dot shows its crop beside the dots for 5 seconds (it does not open the row).
export function ReadyDots({ r, colourOf, grey }) {
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!shown) return undefined;
    const t = setTimeout(() => setShown(null), 5000);
    return () => clearTimeout(t);
  }, [shown]);
  const x = shown && r.xs.find((y) => y.token === shown);
  return (
    // The same height tapped or not: the line keeps room for the crop name (14 Dec).
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0, height: 20 }}>
      <span style={{ display: 'inline-flex', flexWrap: 'nowrap', gap: 0, flexShrink: 0, margin: '0 -2px' }}>
        {r.xs.map((y) => (
          <button key={y.token} type="button" aria-label={y.name || y.crop}
            onClick={(ev) => { ev.stopPropagation(); setShown(shown === y.token ? null : y.token); }}
            style={{ width: 14, height: 18, padding: 0, border: 0, background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: R.round, background: grey ? C.raised : colourOf(y),
              boxShadow: shown === y.token ? `0 0 0 2px ${C.text}` : 'none' }} />
          </button>
        ))}
      </span>
      {x && <span style={{ color: C.muted, whiteSpace: 'nowrap', lineHeight: '20px' }}>{x.name || x.crop}</span>}
    </span>
  );
}

// The circle to tick, while messaging: grey when the node can reach the member neither way.
export function ReadyCircle({ on, can, known }) {
  return (
    <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: R.round, flexShrink: 0, boxSizing: 'border-box',
      border: `2px solid ${!known ? C.raised : can ? (on ? C.accent : C.text) : C.raised}`, background: on ? C.accent : 'transparent' }} />
  );
}

const chip = { flexShrink: 0, whiteSpace: 'nowrap', height: 26, padding: '0 12px', borderRadius: R.round, border: 0, background: C.raised, color: C.text,
  fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: 'pointer' };
const pill = (on) => ({ flexShrink: 0, whiteSpace: 'nowrap', height: 26, padding: '0 10px', borderRadius: R.round, fontFamily: FONT, fontSize: 13, fontWeight: 600, cursor: 'pointer',
  border: `1px solid ${on ? C.muted : C.raised}`, background: on ? C.raised : 'transparent', color: on ? C.text : C.muted });

/** The sort line; while messaging, Confirm and Close at its end (12 Dec); the confirm card and the notes. */
// 12 Dec (executive decision): the filter's options depend on the main sort; no main sort, no filter icon.
const SUBS = {
  new: [['newest', 'Newest first'], ['smallest', 'Smallest amount first'], ['closing', 'Window closing first']],
  // 15 Dec (executive decision): Repay. 17 Dec: named Financed, with By crop and By issue.
  repay: [['overdue', 'Overdue first'], ['harvested', 'Harvested'], ['due', 'Due soonest'], ['largest', 'Largest first'], ['crop', 'By crop'], ['issue', 'By issue']],
};

export function ReadyBar({ ready, order, setOrder, sub, setSub }) {
  const [confirm, setConfirm] = useState(false);
  const unionName = useUnionInfo().name;
  const office = `the ${unionName || 'union'} office`;   // 14 Dec: the templates speak as the union
  const officeTa = `${unionName ? `${unionName} ` : 'சங்க '}அலுவலகத்திற்கு`;
  const { more, setMore } = ready;
  // The pick-up day and time (11 Dec, executive decision): set on the confirm, tomorrow 10:00 to start.
  const [when, setWhen] = useState(() => { const d = new Date(Date.now() + 86400e3); d.setHours(10, 0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); });
  // The message's language (11 Dec): the phone's second language (Settings → Crop names) to start, or English.
  const [cropLang] = useCropLang();
  const second = LANGS.find(([k]) => k === cropLang && k !== 'off');
  const [lang, setLang] = useState(second ? second[0] : 'en');
  const [draft, setDraft] = useState(null);   // 14 Dec: the message as the leader edits it; null = the template's (or empty)
  const [tpl, setTpl] = useState('');
  const [example, setExample] = useState(false);
  const box = useRef(null);   // 14 Dec: a value goes in where the cursor stands
  // 14 Dec: the box grows with the message (a phone shows no resize handle); the handle still drags it larger.
  const grow = (el) => { if (el) { el.style.height = 'auto'; el.style.height = `${Math.max(el.scrollHeight, 120)}px`; } };   // 14 Dec: the box shows what the first member ticked gets   // 14 Dec: '' (empty), 'take' (take cash) or 'repay'
  const whenText = lang === 'ta' && when ? new Date(when).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : when ? new Date(when).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  const { titled, item, picking, picked, howOf, sending, note, setNote, close, send, count } = ready;
  const confirmCard = confirm && (() => {
    const sel = titled.filter((m) => picked[m.key]).map(howOf);
    // 14 Dec (executive decision): any message; {name} and {amount} filled in for each member by the node; two templates
    // to start from; what the first member ticked gets. Rs in English (GSM characters), ₹ in Tamil (Unicode anyway).
    const first = titled.find((m) => picked[m.key]);
    const it0 = first ? item(first) : null;
    const rs = (it0?.amount || 0).toLocaleString('en-IN');
    // 14 Dec (executive decision): the union speaks; Nila only as the agreement's name.
    const TEMPLATES = {
      take: lang === 'ta'
        ? `{name}, உங்கள் Nila ஒப்பந்தம் தயார்: {amount} பணம் மற்றும் உங்கள் வவுச்சர்கள். {date} அன்று ${officeTa} வந்து பெற்றுக்கொள்ளுங்கள்.`
        : `{name}, your Nila agreement is ready: {amount} cash and your vouchers. Please come to ${office} on {date} to take them.`,
      repay: lang === 'ta'
        ? `{name}, உங்கள் Nila ஒப்பந்தத்தை திருப்பிச் செலுத்த வேண்டும். விரைவில் ${officeTa} வாருங்கள்.`
        : `{name}, you need to repay your Nila agreement. Please come to ${office} as soon as you can.`,
    };
    const text = draft ?? TEMPLATES[tpl] ?? '';
    // 14 Dec: {date} = the day and time picked below, the same for every member (filled in here, before sending).
    const dated = text.split('{date}').join(whenText);
    const filled = dated.split('{name}').join(it0?.name || '').split('{amount}').join(lang === 'ta' ? `₹${rs}` : `Rs ${rs}`);
    const insert = (k) => {
      if (example) return;
      const el = box.current;
      const at = el && document.activeElement === el ? el.selectionStart : (el?.dataset.at != null ? Number(el.dataset.at) : text.length);
      const end = el && document.activeElement === el ? el.selectionEnd : at;
      const v = `{${k}}`;
      setDraft(text.slice(0, at) + v + text.slice(end));
      requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(at + v.length, at + v.length); el.dataset.at = at + v.length; } });
    };
    return (
      <ConfirmCard title={`Message ${sel.length} member${sel.length > 1 ? 's' : ''}?`} ok="Send message" okDisabled={!text.trim() || (text.includes('{date}') && !when)} onCancel={() => { setConfirm(false); setDraft(null); setTpl(''); setExample(false); }}
        onOk={() => { setConfirm(false); setDraft(null); setTpl(''); setExample(false); send(whenText, lang, dated); }}>
        {second && (
          <div style={{ display: 'flex', gap: 6 }}>
            {[['en', 'English'], second].map(([k, t]) => (
              <button key={k} type="button" aria-pressed={lang === k} onClick={() => { setLang(k); setDraft(null); }} style={{ ...pill(lang === k), height: 30, padding: '0 12px', fontSize: 14 }}>{t}</button>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.muted }}>
          <span style={{ marginRight: 4 }}>Template</span>
          {[['take', 'Take cash'], ['repay', 'Repay']].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={tpl === k} onClick={() => { setTpl(tpl === k ? '' : k); setDraft(null); }}
              style={{ ...pill(tpl === k), height: 30, padding: '0 12px', fontSize: 14 }}>{l}</button>
          ))}
        </div>
        {text.includes('{date}') && (
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, color: C.muted }}>
            <span>{'{date}'}</span>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)}
              style={{ height: 44, borderRadius: R.button, border: 0, background: C.raised, color: C.text, colorScheme: 'dark', fontFamily: FONT, fontSize: 16, padding: '0 12px' }} />
          </label>
        )}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, color: C.muted }}>
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>The message
            {it0 && text.trim() && <button type="button" aria-pressed={example} onClick={(e) => { e.preventDefault(); setExample(!example); }}
              style={{ ...pill(example), height: 26, padding: '0 10px', fontSize: 13 }}>Show example</button>}</span>
          <textarea ref={(el) => { box.current = el; grow(el); }} onInput={(e) => grow(e.target)} onSelect={(e) => { e.target.dataset.at = e.target.selectionStart; }} aria-label="The message" placeholder="Write the message" value={example && it0 ? filled : text} readOnly={example && !!it0}
            onChange={(e) => setDraft(e.target.value)} rows={4} maxLength={600}
            style={{ background: C.raised, borderRadius: 12, border: 0, padding: '10px 12px', lineHeight: 1.4, color: C.text, fontFamily: FONT,
              fontSize: 16, resize: 'vertical', outline: 'none', minHeight: 120, maxHeight: '50vh', overflowY: 'auto' }} />
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {[['name', '{name}'], ['amount', '{amount}'], ['date', '{date}']].map(([k, l]) => (
              <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(k)} style={{ ...pill(false), height: 26, padding: '0 10px', fontSize: 13 }}>+ {l}</button>
            ))}
            <span>filled in for each member.</span>
          </span>
        </label>
      </ConfirmCard>
    );
  })();
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.muted, fontSize: 13, minHeight: 32 }}>
        <span style={{ marginRight: 4, whiteSpace: 'nowrap' }}>Sort by</span>
        {[['new', 'Agreements'], ['repay', 'Financed'], ['mode', 'Mode']].map(([k, t]) => (
          <button key={k} type="button" aria-pressed={order === k} onClick={() => { if (order !== k) { setOrder(k); setSub(''); } setNote(''); setMore(!!SUBS[k]); }} style={pill(order === k)}>{t}</button>
        ))}
        {/* 12 Dec: a main sort opens its options in the info bar (no filter icon); a tap on it again opens them again; another sort switches (no sort off). */}
      </div>
      {/* 12 Dec: while messaging, on a line of their own under the sort line. */}
      {picking && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" disabled={!count || sending} onClick={() => setConfirm(true)}
            style={{ ...chip, height: 36, padding: '0 16px', fontSize: 14, background: C.accent, color: C.ink, opacity: !count || sending ? 0.5 : 1 }}>{sending ? 'Sending…' : 'Write and send'}</button>
        </div>
      )}
      {/* 12 Dec: one info bar at a time: a note first, then the sort's options, then the messaging hint. */}
      {more && SUBS[order] && !note && (
        <InfoFooter onClose={() => setMore(false)}>
          <span style={{ flex: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, alignSelf: 'center' }}>
            {SUBS[order].map(([k, t]) => {
              const first = SUBS[order][0][0];   // the sort's default option ('' in `sub`)
              const on = sub === k || (!sub && k === first);
              return <button key={k} type="button" aria-pressed={on} onClick={() => { setSub(sub === k || k === first ? '' : k); setMore(false); }}
                style={{ ...pill(on), height: 32, padding: '0 14px', fontSize: 14 }}>{t}</button>;
            })}
          </span>
        </InfoFooter>
      )}
      {picking && !note && !(more && SUBS[order]) && <InfoFooter text="Tick who to message. We send an SMS or an app notification to each member you select." />}
      {confirmCard}
      {note && <InfoFooter tone={/not|Could/.test(note) ? 'warn' : undefined} text={note} onClose={() => setNote('')} />}
    </>
  );
}

// 14 Dec: while messaging, how the member gets it, next to the amount.
export function ReachChip({ how }) {
  if (!how) return null;
  return <span style={{ height: 24, padding: '0 8px', borderRadius: R.round, background: C.raised, color: C.muted, fontSize: 11, fontWeight: 700,
    display: 'flex', alignItems: 'center', letterSpacing: 0.4 }}>{how === 'sms' ? 'SMS' : 'NOTIF'}</span>;
}

/** Message (12 Dec: next to Add, with an icon; style = that button's): opens the circles, again closes them. */
export function ReadySend({ ready, style }) {
  return (
    <button type="button" aria-label="Message members" aria-pressed={ready.picking} onClick={ready.picking ? ready.close : ready.open}
      style={{ ...style, ...(ready.picking ? { background: C.accent, color: C.ink } : {}) }}>
      <MessageIcon color={ready.picking ? C.ink : C.text} />Message
    </button>
  );
}
