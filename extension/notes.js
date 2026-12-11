// Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the MIT License: see LICENSE.
// Notes: the user's own notes, kept in this browser only (storage.local `notes`, newest first). Written from the panel,
// from the right-click menu on a page, and by the agent (note_save). The panel reads them; an assistant can read back only the ones it wrote itself (note_list).
export const NOTE_MAX = 20000; // characters in one note
export const NOTES_MAX = 2000; // a full list refuses new notes: an old note is never dropped to make room

export async function getNotes() { return (await chrome.storage.local.get('notes')).notes || []; }

// One change at a time in this context (the panel and the background each have their own queue).
let queue = Promise.resolve();
function change(fn) {
  const run = queue.then(async () => {
    const notes = await getNotes();
    const out = await fn(notes);
    await chrome.storage.local.set({ notes });
    return out;
  });
  queue = run.catch(() => {});
  return run;
}

// from: 'user' (written in the panel), 'page' (right-click on a page), 'chat' (kept from an answer), 'agent' (note_save); sched: the assistant that wrote it (its schedule id); by: the chat or assistant
export function addNote({ text, url, title, from = 'user', by, sched }) {
  const body = String(text || '').trim().slice(0, NOTE_MAX);
  if (!body) return Promise.reject(new Error('empty'));
  return change((notes) => {
    if (notes.length >= NOTES_MAX) throw new Error('full');
    const now = Date.now();
    const note = { id: crypto.randomUUID(), text: body, createdAt: now, updatedAt: now, from };
    if (/^https?:/.test(url || '')) { note.url = String(url).slice(0, 2000); note.title = String(title || '').slice(0, 200); }
    if (by) note.by = String(by).slice(0, 100);
    if (sched) note.sched = String(sched).slice(0, 100);
    notes.unshift(note);
    return note;
  });
}
export function updateNote(id, text) {
  const body = String(text || '').trim().slice(0, NOTE_MAX);
  if (!body) return Promise.reject(new Error('empty'));
  return change((notes) => {
    const n = notes.find((x) => x.id === id);
    if (n) { n.text = body; n.updatedAt = Date.now(); }
    return n;
  });
}
export function deleteNote(id) {
  return change((notes) => { const i = notes.findIndex((x) => x.id === id); if (i >= 0) notes.splice(i, 1); });
}
