/** Styles for the closed shadow root (kept in TS so entrypoint loading needs no CSS pipeline). */
export default `
:host {
  all: initial;
}

.root {
  --bg: #ffffff;
  --bg-soft: #f4f6f8;
  --fg: #111827;
  --muted: #6b7280;
  --border: #e5e7eb;
  --accent: #0d9488;
  --accent-fg: #ffffff;
  --accent-soft: #ccfbf1;
  --warn: #b45309;
  --warn-bg: #fef3c7;
  --danger: #b91c1c;
  --danger-bg: #fee2e2;
  --info-bg: #e0f2fe;
  --info: #075985;
  --shadow: 0 18px 48px rgba(15, 23, 42, 0.22), 0 2px 6px rgba(15, 23, 42, 0.08);
  font: 13px/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  color: var(--fg);
  color-scheme: light;
}

.root[data-theme='dark'] {
  --bg: #111827;
  --bg-soft: #1f2937;
  --fg: #f3f4f6;
  --muted: #9ca3af;
  --border: #374151;
  --accent: #2dd4bf;
  --accent-fg: #042f2e;
  --accent-soft: #134e4a;
  --warn: #fbbf24;
  --warn-bg: #422006;
  --danger: #f87171;
  --danger-bg: #450a0a;
  --info-bg: #0c2a3d;
  --info: #7dd3fc;
  --shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
  color-scheme: dark;
}

*, *::before, *::after {
  box-sizing: border-box;
}

button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  border: 0;
  background: none;
}

/* ---------- Selection overlay ---------- */

.overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  cursor: crosshair;
  background: rgba(15, 23, 42, 0.38);
  touch-action: none;
  user-select: none;
}

.overlay.selecting {
  background: transparent;
}

.selection {
  position: fixed;
  display: none;
  border: 2px solid var(--accent);
  border-radius: 4px;
  box-shadow: 0 0 0 100vmax rgba(15, 23, 42, 0.38);
  pointer-events: none;
}

.selection .size {
  position: absolute;
  right: -2px;
  bottom: -24px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--accent);
  color: var(--accent-fg);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.hint {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px 8px 14px;
  border-radius: 999px;
  background: var(--bg);
  color: var(--fg);
  box-shadow: var(--shadow);
  white-space: nowrap;
  pointer-events: auto;
}

.hint kbd {
  padding: 1px 6px;
  border: 1px solid var(--border);
  border-bottom-width: 2px;
  border-radius: 4px;
  font: 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: var(--muted);
}

.hint .cancel {
  min-height: 32px;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--bg-soft);
}

/* ---------- Result panel ---------- */

.panel {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 2147483647;
  width: min(380px, calc(100vw - 32px));
  max-height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg);
  box-shadow: var(--shadow);
  overflow: hidden;
  animation: pop 160ms ease-out;
}

@keyframes pop {
  from { opacity: 0; transform: translateY(-6px) scale(0.98); }
  to { opacity: 1; transform: none; }
}

@media (prefers-reduced-motion: reduce) {
  .panel { animation: none; }
}

.panel-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 10px 10px 14px;
  border-bottom: 1px solid var(--border);
}

.brand {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 650;
  color: var(--accent);
}

.panel-title {
  flex: 1;
  min-width: 0;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-btn {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  color: var(--muted);
}

.icon-btn:hover {
  background: var(--bg-soft);
  color: var(--fg);
}

.panel-body {
  overflow: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.panel-foot {
  display: flex;
  justify-content: flex-end;
  padding: 8px 12px 12px;
}

.card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chip {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
}

.chip.blocked {
  background: var(--danger-bg);
  color: var(--danger);
}

.format {
  margin-left: auto;
  color: var(--muted);
  font-size: 11px;
}

.domain {
  font-size: 15px;
  font-weight: 650;
  word-break: break-all;
}

.raw {
  max-height: 120px;
  overflow: auto;
  padding: 8px;
  border-radius: 8px;
  background: var(--bg-soft);
  font: 12px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.fields {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 4px 10px;
  align-items: center;
}

.fields dt {
  color: var(--muted);
}

.fields dd {
  margin: 0;
  font-weight: 550;
  word-break: break-word;
}

.fields .mini {
  width: 26px;
  height: 26px;
}

.amount {
  font-size: 16px;
  color: var(--accent);
}

.notice {
  display: flex;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 12px;
}

.notice svg {
  flex: none;
  margin-top: 1px;
}

.notice strong {
  display: block;
}

.notice.warn { background: var(--warn-bg); color: var(--warn); }
.notice.info { background: var(--info-bg); color: var(--info); }
.notice.danger { background: var(--danger-bg); color: var(--danger); }
.notice.ok { background: var(--accent-soft); color: var(--accent); }

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 5px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg);
  font-weight: 550;
}

.btn:hover {
  background: var(--bg-soft);
}

.btn.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-fg);
}

.btn.primary:hover {
  filter: brightness(1.08);
}

.btn.danger {
  border-color: var(--danger);
  background: var(--danger);
  color: #fff;
}

.btn:focus-visible,
.icon-btn:focus-visible,
.cancel:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 16px 8px;
  text-align: center;
  color: var(--muted);
}

.empty strong {
  color: var(--fg);
  font-size: 14px;
}

.qr-box {
  display: grid;
  place-items: center;
  padding: 12px;
  border-radius: 10px;
  background: #fff;
}

.qr-box svg {
  width: 220px;
  height: 220px;
}

/* ---------- Form fields ---------- */

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-weight: 550;
}

.field input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  color: var(--fg);
  font: inherit;
  font-weight: 400;
}

.field input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

/* ---------- Security notes ---------- */

.alerts {
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
}

.alert {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 9px 12px;
}

.alert + .alert {
  border-top: 1px solid var(--border);
}

.alert-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
}

.alert.warn .alert-icon { background: var(--warn-bg); color: var(--warn); }
.alert.info .alert-icon { background: var(--info-bg); color: var(--info); }

.alert strong {
  display: block;
  font-size: 13px;
  font-weight: 600;
  line-height: 24px;
}

.alert p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.45;
}

/* ---------- Hover badge ---------- */

.badge {
  position: fixed;
  z-index: 2147483645;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 380px;
  padding: 6px 6px 6px 10px;
  border: 1.5px solid var(--accent);
  border-radius: 999px;
  background: var(--bg);
  color: var(--fg);
  box-shadow: var(--shadow);
  font-size: 14px;
  font-weight: 600;
  animation: pop 140ms ease-out;
}

.badge.risky {
  border-color: var(--warn);
}

.badge .logo {
  flex: none;
  display: grid;
  color: var(--accent);
}

.badge.risky .logo {
  color: var(--warn);
}

.badge .label {
  min-width: 0;
  padding: 0;
  font-weight: 600;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge .label.link {
  color: var(--accent);
  cursor: pointer;
}

.badge.risky .label.link {
  color: var(--warn);
}

.badge .label:hover {
  filter: brightness(0.85);
}

.badge-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: var(--bg-soft);
  color: var(--fg);
}

.badge-icon:hover {
  background: var(--accent);
  color: var(--accent-fg);
}

.badge.risky .badge-icon:first-of-type:hover {
  background: var(--warn);
  color: #fff;
}

.badge-icon:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
`;
