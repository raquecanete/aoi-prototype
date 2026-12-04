window.Notifications = (() => {
  let renderId = 0;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));

  function dateLabel(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'Date unavailable'
      : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function renderList(app, notifications) {
    const isAdmin = AppState.currentUser?.role === 'admin';
    const unread = notifications.filter(notification => !notification.readAt).length;
    const cards = notifications.map(notification => {
      const read = Boolean(notification.readAt);
      const isEdit = notification.type === 'rcv-edited' || notification.type === 'row-edited';
      const details = isEdit
        ? `<p>${esc(notification.sheetName)} · Row ${esc(notification.rowNumber)} · Updated: ${esc((notification.fieldNames || []).join(', '))}</p>`
        : '';
      return `<article class="notification-card ${read ? 'is-read' : 'is-unread'}">
        <span class="notification-icon" aria-hidden="true">${isEdit ? '✎' : '⇧'}</span>
        <div class="notification-content">
          <div class="notification-title-row"><h2>${esc(notification.title)}</h2>${read ? '<span class="notification-read-label">Read</span>' : '<span class="notification-unread-label">New</span>'}</div>
          <p><strong>${esc(notification.fileName)}</strong>${notification.versionNo ? ` · Version ${esc(notification.versionNo)}` : ''}</p>
          ${isEdit ? details : ''}
          <p>${isEdit ? 'Edited by' : 'Imported by'} ${esc(notification.createdByName)}${notification.createdByRole ? ` · ${esc(notification.createdByRole)}` : ''} · ${esc(dateLabel(notification.createdAt))}</p>
        </div>
        <div class="notification-actions">
          ${read ? '' : `<button class="select" type="button" data-notification-read="${esc(notification.id)}">Mark as read</button>`}
          <button class="primary-btn" type="button" data-notification-monitoring="${esc(notification.id)}">Open monitoring</button>
        </div>
      </article>`;
    }).join('');
    const subtitle = isAdmin
      ? 'Edits from Marker, Cutting, Embellishment, Sewing, and Washing users will appear here.'
      : 'Import updates from Admin will appear here.';
    const emptyMessage = isAdmin
      ? 'When a department user edits assigned monitoring fields, you will see the row and changed fields here.'
      : 'When Admin imports a workbook, you will see the update here.';
    app.innerHTML = `<div class="page-heading notifications-page-heading"><div><p class="eyebrow">WORKSPACE UPDATES</p><h1>Notifications</h1><p class="page-subtitle">${subtitle}</p></div><button id="notificationsMarkAll" class="select" type="button" ${unread ? '' : 'disabled'}>Mark all as read${unread ? ` (${unread})` : ''}</button></div>
      <section class="notification-list" aria-label="Your notifications" aria-live="polite">
        ${cards || `<div class="card notification-empty"><span class="notification-empty-icon" aria-hidden="true">✓</span><h2>You are all caught up</h2><p>${emptyMessage}</p></div>`}
      </section>`;
    app.querySelector('#notificationsMarkAll').onclick = async () => {
      try {
        await AppState.markAllNotificationsRead();
        await render();
      } catch (error) {
        App.toast(`Could not update notifications: ${error.message}`, 'error');
      }
    };
    app.querySelectorAll('[data-notification-read]').forEach(button => {
      button.onclick = async () => {
        try {
          await AppState.markNotificationRead(button.dataset.notificationRead);
          await render();
        } catch (error) {
          App.toast(`Could not update notification: ${error.message}`, 'error');
        }
      };
    });
    app.querySelectorAll('[data-notification-monitoring]').forEach(button => {
      button.onclick = async () => {
        const notification = notifications.find(item => item.id === button.dataset.notificationMonitoring);
        try {
          if (notification && !notification.readAt) await AppState.markNotificationRead(notification.id);
          if (notification?.type === 'rcv-edited' || notification?.type === 'row-edited') {
            await SampleRoomMonitoring.openFromNotification(notification);
          } else {
            App.navigate('monitoring');
          }
        } catch (error) {
          App.toast(`Could not open the monitoring page: ${error.message}`, 'error');
        }
      };
    });
  }

  async function render() {
    const app = document.getElementById('app');
    if (!app) return;
    const token = ++renderId;
    app.innerHTML = '<section class="card notification-loading" role="status">Loading notifications…</section>';
    try {
      const notifications = await AppState.listNotifications();
      if (token === renderId) renderList(app, notifications);
    } catch (error) {
      if (token !== renderId) return;
      app.innerHTML = `<section class="card notification-error" role="alert"><h1>Notifications unavailable</h1><p>${esc(error.message)}</p><button class="select" id="notificationsRetry" type="button">Try again</button></section>`;
      app.querySelector('#notificationsRetry').onclick = () => render();
    }
  }

  return { render };
})();
