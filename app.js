(() => {
  const list = document.getElementById('comments-list');
  const form = document.getElementById('comment-form');
  const authorInput = document.getElementById('author-input');
  const textInput = document.getElementById('comment-input');
  const submitButton = document.getElementById('submit-button');
  const composerPanel = document.getElementById('composer-panel');
  const composerOpen = document.getElementById('composer-open');
  const composerClose = document.getElementById('composer-close');
  const composerTitle = document.getElementById('composer-title');
  const composerStatus = document.getElementById('composer-status');
  const replyIndicator = document.getElementById('reply-indicator');
  const replyLabel = document.getElementById('reply-label');
  const cancelReplyButton = document.getElementById('cancel-reply');

  const sampleComments = [
    { id: 'sample-1', parent_id: null, author_name: 'Матвей Прайм В Прайме 🥰', body: 'был бы бабой - отдался такому мужчине клянусь😁😁', display_date: '14 мар в 23:53', avatar: 1, initial_likes: 1, created_at: '2026-03-14T23:53:00Z' },
    { id: 'sample-2', parent_id: null, author_name: 'Максим Рассказа В Прайме', body: 'был бы бабой - отдался такому мужчине клянусь😁😁', display_date: '14 мар в 23:54', avatar: 2, initial_likes: 1, created_at: '2026-03-14T23:54:00Z' },
    { id: 'sample-3', parent_id: null, author_name: 'Андрей Загретдинов 🕴️', body: 'был бы бабой - отдался такому мужчине клянусь😁😁', display_date: '15 мар в 0:44', avatar: 3, initial_likes: 1, created_at: '2026-03-15T00:44:00Z' },
    { id: 'sample-4', parent_id: null, author_name: 'Даниил Либерт 🌌', body: 'был бы бабой - отдался такому мужчине клянусь😁😁', display_date: '15 мар в 23:49', avatar: 4, initial_likes: 1, created_at: '2026-03-15T23:49:00Z' },
    { id: 'sample-5', parent_id: null, author_name: 'Иван Арнаев 💕', body: 'был бы бабой - отдался такому мужчине клянусь😁😁', display_date: '16 мар в 16:32', avatar: 5, initial_likes: 1, created_at: '2026-03-16T16:32:00Z' }
  ];

  let client = null;
  let currentUser = null;
  let comments = [];
  let likesByComment = new Map();
  let replyToId = null;
  let sampleMode = false;
  let isLoading = false;

  authorInput.value = localStorage.getItem('vk-comment-author') || '';

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function showMessage(message, kind = 'info') {
    composerStatus.textContent = message;
    composerStatus.dataset.kind = kind;
  }

  function formatDate(comment) {
    if (comment.display_date) return comment.display_date;
    const date = new Date(comment.created_at);
    const day = date.getDate();
    const month = new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(date).replace('.', '');
    const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
    return `${day} ${month} в ${time}`;
  }

  function getLikes(commentId) {
    return likesByComment.get(commentId) || [];
  }

  function renderComment(comment, isReply = false) {
    const wrapper = element('article', isReply ? 'comment reply' : 'comment');
    const avatar = document.createElement('img');
    avatar.className = 'comment-avatar';
    avatar.src = `./avatars/avatar-${Math.min(5, Math.max(1, Number(comment.avatar) || 1))}.jpg`;
    avatar.alt = '';
    avatar.loading = 'lazy';
    wrapper.append(avatar);

    const main = element('div', 'comment-main');
    main.append(element('div', 'comment-author', comment.author_name));
    main.append(element('div', 'comment-text', comment.body));

    const meta = element('div', 'comment-meta');
    meta.append(element('span', 'comment-date', formatDate(comment)));

    if (!isReply) {
      const replyButton = element('button', 'reply-button', 'Ответить');
      replyButton.type = 'button';
      replyButton.addEventListener('click', () => {
        setReplyTarget(comment.id, comment.author_name);
      });
      meta.append(replyButton);
    }

    const likes = getLikes(comment.id);
    const alreadyLiked = Boolean(currentUser && likes.some(like => like.user_id === currentUser.id));
    const totalLikes = Number(comment.initial_likes || 0) + likes.length;
    const likeButton = element('button', `like-button${alreadyLiked ? ' liked' : ''}`);
    likeButton.type = 'button';
    likeButton.setAttribute('aria-label', alreadyLiked ? 'Убрать отметку нравится' : 'Нравится');
    likeButton.append(element('span', 'like-heart', alreadyLiked ? '♥' : '♡'));
    likeButton.append(element('span', 'like-count', String(totalLikes)));
    likeButton.addEventListener('click', () => toggleLike(comment.id));
    meta.append(likeButton);

    main.append(meta);
    wrapper.append(main);
    return wrapper;
  }

  function renderComments() {
    list.replaceChildren();
    if (!comments.length) {
      list.append(element('div', 'empty-state', 'Пока нет комментариев. Будьте первым!'));
      return;
    }

    const roots = comments.filter(comment => !comment.parent_id);
    roots.forEach(comment => {
      const replies = comments.filter(item => item.parent_id === comment.id);
      const group = element('div', 'comment-group');
      group.append(renderComment(comment));
      if (replies.length) {
        const replyContainer = element('div', 'replies');
        replies.forEach(reply => replyContainer.append(renderComment(reply, true)));
        group.append(replyContainer);
      }
      list.append(group);
    });
  }

  function setReplyTarget(id, name) {
    replyToId = id;
    replyLabel.textContent = `Ответ для: ${name}`;
    replyIndicator.hidden = false;
    composerTitle.textContent = 'Ответ на комментарий';
    textInput.placeholder = `Ответить ${name}...`;
    openComposer();
    textInput.focus();
  }

  function clearReplyTarget() {
    replyToId = null;
    replyIndicator.hidden = true;
    replyLabel.textContent = '';
    composerTitle.textContent = 'Новый комментарий';
    textInput.placeholder = 'Написать комментарий...';
  }

  function openComposer() {
    composerPanel.hidden = false;
    composerOpen.setAttribute('aria-expanded', 'true');
    if (!replyToId) textInput.focus();
  }

  function closeComposer() {
    composerPanel.hidden = true;
    composerOpen.setAttribute('aria-expanded', 'false');
  }

  async function loadComments() {
    if (!client || isLoading) return;
    isLoading = true;
    try {
      const { data, error } = await client
        .from('comments')
        .select('id,parent_id,author_name,body,avatar,created_at,display_date,initial_likes')
        .order('created_at', { ascending: true });
      if (error) throw error;

      const { data: likeRows, error: likesError } = await client
        .from('comment_likes')
        .select('comment_id,user_id');
      if (likesError) throw likesError;

      comments = data || [];
      likesByComment = new Map();
      (likeRows || []).forEach(like => {
        const rows = likesByComment.get(like.comment_id) || [];
        rows.push(like);
        likesByComment.set(like.comment_id, rows);
      });
      renderComments();
    } catch (error) {
      console.error(error);
      list.replaceChildren(element('div', 'error-state', 'Не удалось загрузить комментарии. Проверьте настройки Supabase и SQL-схему.'));
    } finally {
      isLoading = false;
    }
  }

  async function toggleLike(commentId) {
    if (sampleMode || !client || !currentUser) {
      showMessage('Подключите Supabase, чтобы ставить лайки.', 'error');
      openComposer();
      return;
    }

    const currentLikes = getLikes(commentId);
    const alreadyLiked = currentLikes.some(like => like.user_id === currentUser.id);
    let result;
    if (alreadyLiked) {
      result = await client
        .from('comment_likes')
        .delete()
        .eq('comment_id', commentId)
        .eq('user_id', currentUser.id);
    } else {
      result = await client
        .from('comment_likes')
        .insert({ comment_id: commentId, user_id: currentUser.id });
    }

    if (result.error) {
      console.error(result.error);
      showMessage('Не удалось изменить отметку нравится.', 'error');
      openComposer();
      return;
    }
    await loadComments();
  }

  async function connectSupabase() {
    const config = window.APP_CONFIG || {};
    const configured = config.supabaseUrl &&
      config.supabaseKey &&
      !config.supabaseUrl.includes('YOUR-PROJECT') &&
      !config.supabaseKey.includes('YOUR_SUPABASE');

    if (!configured || !window.supabase?.createClient) {
      sampleMode = true;
      comments = sampleComments;
      renderComments();
      list.prepend(element('div', 'setup-state', 'Предпросмотр. Заполни config.js и выполни supabase/schema.sql, чтобы включить общие комментарии.'));
      return;
    }

    client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey);
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (sessionData.session?.user) {
      currentUser = sessionData.session.user;
    } else {
      const { data, error } = await client.auth.signInAnonymously();
      if (error) throw error;
      currentUser = data.user;
    }
    await loadComments();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = authorInput.value.trim().slice(0, 32) || 'Гость';
    const body = textInput.value.trim();
    if (!body) {
      textInput.focus();
      return;
    }
    if (sampleMode || !client || !currentUser) {
      showMessage('Сначала подключи Supabase по инструкции в README.md.', 'error');
      return;
    }

    submitButton.disabled = true;
    showMessage('Отправка...');
    const avatar = 1 + Math.floor(Math.random() * 5);
    const { error } = await client.from('comments').insert({
      parent_id: replyToId,
      user_id: currentUser.id,
      author_name: name,
      body,
      avatar
    });

    if (error) {
      console.error(error);
      const message = error.message?.includes('часто') || error.message?.includes('Пауза')
        ? 'Подожди немного перед следующим комментарием.'
        : 'Не удалось отправить. Проверь подключение и настройки Supabase.';
      showMessage(message, 'error');
      submitButton.disabled = false;
      return;
    }

    localStorage.setItem('vk-comment-author', name);
    authorInput.value = name;
    textInput.value = '';
    clearReplyTarget();
    showMessage('Комментарий опубликован.', 'success');
    submitButton.disabled = false;
    await loadComments();
    list.scrollTop = list.scrollHeight;
    closeComposer();
  });

  composerOpen.addEventListener('click', () => {
    if (composerPanel.hidden) openComposer();
    else closeComposer();
  });
  composerClose.addEventListener('click', closeComposer);
  cancelReplyButton.addEventListener('click', clearReplyTarget);

  document.getElementById('main-photo').addEventListener('error', event => {
    event.currentTarget.classList.add('image-missing');
  });

  connectSupabase().catch(error => {
    console.error(error);
    list.replaceChildren(element('div', 'error-state', 'Не удалось подключиться к Supabase. Проверь URL, ключ и включение анонимной авторизации.'));
  });

  window.addEventListener('focus', () => {
    if (client && !sampleMode) loadComments();
  });
  window.setInterval(() => {
    if (client && !sampleMode) loadComments();
  }, 20000);
})();
