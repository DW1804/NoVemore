let sequence = 0;

export function watchCouple(client, id, coupleId, refresh, leave) {
  let closed = false;
  let timer;
  function schedule() {
    if (closed || timer || document.hidden) return;
    timer = setTimeout(() => {
      timer = null;
      refresh();
    }, 150);
  }
  const channel = client.channel(`workspace:${id}:${coupleId || 'solo'}:${++sequence}`);
  function observe(table, event, filter, callback = schedule) {
    channel.on('postgres_changes', { schema: 'public', table, event, filter }, callback);
  }
  observe('profiles', 'UPDATE', 'id=eq.' + id, ({ new: profile }) => {
    if (closed) return;
    if (coupleId && profile.couple_id !== coupleId) leave(coupleId);
    else schedule();
  });
  if (coupleId) {
    observe('couples', 'UPDATE', 'id=eq.' + coupleId);
    for (const event of ['INSERT', 'UPDATE']) {
      observe('checklist_items', event, 'couple_id=eq.' + coupleId);
    }
    // task_score also updates couples on DELETE, including zero-point deletes.
  }
  channel.subscribe(status => {
    if (status === 'SUBSCRIBED') schedule();
  });
  window.addEventListener('online', schedule);
  document.addEventListener('visibilitychange', schedule);
  return () => {
    closed = true;
    clearTimeout(timer);
    window.removeEventListener('online', schedule);
    document.removeEventListener('visibilitychange', schedule);
    void client.removeChannel(channel);
  };
}
