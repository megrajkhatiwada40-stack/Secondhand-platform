import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  MessageCircle,
  RefreshCw,
  Send,
  Store,
  WifiOff,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Avatar from '../components/ui/Avatar';
import Button, { buttonClasses } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Loading';
import SafeImage from '../components/ui/SafeImage';
import { cx } from '../lib/cx';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPrice } from '../lib/marketplace';
import {
  getConnectionState,
  subscribeConnectionState,
} from '../lib/realtime';
import { useRealtimeEvent } from '../lib/useRealtime';
import { MESSAGE_MAX } from '../lib/schemas/customerSchemas';
import { customerService } from '../services/customerService';
import { useAuthStore } from '../store/authStore';

async function fetchAllMessages(conversationId) {
  const first = await customerService.getMessages(conversationId, { page: 1, limit: 100 });
  let items = first.items;
  const totalPages = Math.min(Number(first.meta?.totalPages) || 1, 10);
  for (let page = 2; page <= totalPages; page += 1) {
    const next = await customerService.getMessages(conversationId, { page, limit: 100 });
    items = items.concat(next.items);
  }
  return items;
}

function getParticipantName(participant) {
  if (!participant) return 'Unknown user';
  return participant.businessName || participant.fullName || 'Unknown user';
}

function ConversationListSkeleton() {
  return (
    <div role="status" aria-label="Loading conversations" className="space-y-1 p-3">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-xl p-2.5">
          <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="mt-2 h-3 w-full" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading conversations…</span>
    </div>
  );
}

function ThreadSkeleton() {
  return (
    <div role="status" aria-label="Loading messages" className="space-y-4 p-5">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-12 w-2/3 rounded-2xl" />
      <Skeleton className="ml-auto h-12 w-1/2 rounded-2xl" />
      <Skeleton className="h-12 w-3/5 rounded-2xl" />
      <span className="sr-only">Loading message history…</span>
    </div>
  );
}

export default function MessagesPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  const basePath = location.pathname.startsWith('/seller') ? '/seller/messages' : '/account/messages';

  const [conversations, setConversations] = useState([]);
  const [conversationsStatus, setConversationsStatus] = useState('loading');
  const [conversationsError, setConversationsError] = useState(null);

  const [activeConversation, setActiveConversation] = useState(null);
  const [threadStatus, setThreadStatus] = useState('idle');
  const [threadError, setThreadError] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(null);

  const [connectionState, setConnectionState] = useState(getConnectionState());

  const activeIdRef = useRef(conversationId || null);
  const threadRequestRef = useRef(0);
  const sendingRef = useRef(false);
  const textareaRef = useRef(null);
  const messagesEndRef = useRef(null);
  const conversationsLoadedRef = useRef(false);

  useEffect(() => {
    activeIdRef.current = conversationId || null;
  }, [conversationId]);

  useEffect(() => subscribeConnectionState(setConnectionState), []);

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setConversationsStatus('loading');
      setConversationsError(null);
    }
    try {
      const { items } = await customerService.getConversations({ limit: 50 });
      setConversations(Array.isArray(items) ? items : []);
      setConversationsStatus('ready');
      setConversationsError(null);
      conversationsLoadedRef.current = true;
    } catch (error) {
      if (!silent || !conversationsLoadedRef.current) {
        setConversationsError(getApiError(error));
        setConversationsStatus('error');
      }
    }
  }, []);

  const markThreadRead = useCallback(async (id) => {
    try {
      const result = await customerService.markConversationRead(id);
      const readAt = result?.readAt || new Date().toISOString();
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === id ? { ...conversation, unreadCount: 0 } : conversation,
        ),
      );
      setActiveConversation((prev) =>
        prev && prev.id === id ? { ...prev, unreadCount: 0 } : prev,
      );
      if (activeIdRef.current === id) {
        setMessages((prev) =>
          prev.map((message) =>
            !message.isMine && !message.readAt ? { ...message, readAt } : message,
          ),
        );
      }
    } catch {
      // Read receipts are best effort and must not block the thread.
    }
  }, []);

  const loadThread = useCallback(
    async (id, { silent = false } = {}) => {
      if (!id) return;
      const requestId = threadRequestRef.current + 1;
      threadRequestRef.current = requestId;
      if (!silent) {
        setThreadStatus('loading');
        setThreadError(null);
        setSendError(null);
        setActiveConversation(null);
        setMessages([]);
        setMessagesLoading(true);
      }
      try {
        const [conversation, list] = await Promise.all([
          customerService.getConversation(id),
          fetchAllMessages(id),
        ]);
        if (threadRequestRef.current !== requestId) return;
        setActiveConversation(conversation);
        setMessages(list);
        setThreadStatus('ready');
        setThreadError(null);
        setMessagesLoading(false);
        const hasUnread =
          Number(conversation?.unreadCount) > 0 ||
          list.some((message) => !message.isMine && !message.readAt);
        if (hasUnread) markThreadRead(id);
      } catch (error) {
        if (threadRequestRef.current !== requestId) return;
        setMessagesLoading(false);
        if (!silent) {
          setThreadError(getApiError(error));
          setThreadStatus('error');
        }
      }
    },
    [markThreadRead],
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    setDraft('');
    setSendError(null);
    if (!conversationId) {
      threadRequestRef.current += 1;
      setActiveConversation(null);
      setMessages([]);
      setThreadStatus('idle');
      setThreadError(null);
      return;
    }
    loadThread(conversationId);
  }, [conversationId, loadThread]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages.length, conversationId]);

  const appendMessage = useCallback((message) => {
    if (!message?.id) return;
    setMessages((prev) => (prev.some((item) => item.id === message.id) ? prev : [...prev, message]));
  }, []);

  const updateConversationPreview = useCallback(
    (message, { incrementUnread = false } = {}) => {
      if (!message?.conversationId) return;
      setConversations((prev) => {
        const exists = prev.some((conversation) => conversation.id === message.conversationId);
        if (!exists) {
          loadConversations({ silent: true });
          return prev;
        }
        const updated = prev.map((conversation) =>
          conversation.id === message.conversationId
            ? {
                ...conversation,
                lastMessage: {
                  id: message.id,
                  body: message.body,
                  senderId: message.senderId,
                  createdAt: message.createdAt,
                  readAt: message.readAt ?? null,
                },
                lastMessageAt: message.createdAt,
                unreadCount: incrementUnread
                  ? (Number(conversation.unreadCount) || 0) + 1
                  : conversation.unreadCount,
              }
            : conversation,
        );
        const index = updated.findIndex(
          (conversation) => conversation.id === message.conversationId,
        );
        if (index > 0) {
          const [item] = updated.splice(index, 1);
          return [item, ...updated];
        }
        return updated;
      });
    },
    [loadConversations],
  );

  useRealtimeEvent('message:new', (payload) => {
    if (!payload?.id) return;
    const activeId = activeIdRef.current;
    if (payload.conversationId === activeId) {
      appendMessage({ ...payload, isMine: payload.senderId === user?.id });
      if (payload.senderId !== user?.id) markThreadRead(activeId);
      updateConversationPreview(payload, { incrementUnread: false });
    } else {
      updateConversationPreview(payload, {
        incrementUnread: payload.senderId !== user?.id,
      });
    }
  });

  useRealtimeEvent('message:sent', (payload) => {
    if (!payload?.id) return;
    if (payload.conversationId === activeIdRef.current) {
      appendMessage({ ...payload, isMine: true });
    }
    updateConversationPreview(
      { ...payload, senderId: payload.senderId || user?.id },
      { incrementUnread: false },
    );
  });

  useRealtimeEvent('message:read', (payload) => {
    if (!payload?.conversationId) return;
    const readByMe = payload.readerId === user?.id;
    if (readByMe) {
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === payload.conversationId
            ? { ...conversation, unreadCount: 0 }
            : conversation,
        ),
      );
    }
    if (payload.conversationId === activeIdRef.current) {
      setMessages((prev) =>
        prev.map((message) => {
          const shouldMark = readByMe ? !message.isMine : message.isMine;
          return shouldMark && !message.readAt ? { ...message, readAt: payload.readAt } : message;
        }),
      );
    }
  });

  useRealtimeEvent('realtime:connected', () => {
    loadConversations({ silent: true });
    if (activeIdRef.current) loadThread(activeIdRef.current, { silent: true });
  });

  const handleSend = async (event) => {
    event?.preventDefault?.();
    if (!conversationId || sendingRef.current) return;
    const body = draft.trim();
    if (!body) {
      setSendError('Write a message before sending.');
      return;
    }
    if (body.length > MESSAGE_MAX) {
      setSendError(`Messages can be at most ${MESSAGE_MAX} characters.`);
      return;
    }

    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    try {
      const message = await customerService.sendMessage(conversationId, body);
      if (message) {
        appendMessage({ ...message, conversationId: message.conversationId || conversationId, isMine: true });
        updateConversationPreview(
          { ...message, conversationId: message.conversationId || conversationId, senderId: message.senderId || user?.id },
          { incrementUnread: false },
        );
      }
      setDraft('');
      textareaRef.current?.focus?.();
    } catch (error) {
      setSendError(getApiError(error).message || 'Your message could not be sent. Please try again.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleComposerKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const activeOther = activeConversation?.otherParticipant || null;
  const activeOtherName = getParticipantName(activeOther);
  const activeProduct = activeConversation?.product || null;
  const showList = useMemo(() => !conversationId, [conversationId]);

  return (
    <div>
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Support</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Messages
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
          Ask salespeople about products, delivery or an order. Messages update live when you are
          connected.
        </p>
      </div>

      {connectionState === 'reconnecting' ? (
        <Alert variant="warning" className="mt-4">
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            Connection lost. Reconnecting… Your conversations will refresh automatically when the
            connection returns.
          </span>
        </Alert>
      ) : null}

      <div className="mt-5 grid overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card md:h-[640px] md:grid-cols-[300px_minmax(0,1fr)]">
        <aside
          aria-label="Conversations"
          className={cx(
            'flex min-h-0 flex-col border-slate-200 md:border-r',
            conversationId ? 'hidden md:flex' : 'flex',
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-extrabold text-slate-900">Conversations</h2>
            <button
              type="button"
              onClick={() => loadConversations({ silent: true })}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="Refresh conversations"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {conversationsStatus === 'loading' ? <ConversationListSkeleton /> : null}

            {conversationsStatus === 'error' ? (
              <div className="p-4">
                <Alert variant="error">
                  {conversationsError?.message || 'Conversations could not be loaded.'}
                  <button
                    type="button"
                    onClick={() => loadConversations()}
                    className="ml-2 font-bold underline underline-offset-2"
                  >
                    Retry
                  </button>
                </Alert>
              </div>
            ) : null}

            {conversationsStatus === 'ready' && conversations.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={MessageCircle}
                  title="No conversations yet"
                  description="Message a seller from any product page to start a conversation."
                  action={
                    <Link to="/products" className={buttonClasses({ variant: 'primary', size: 'sm' })}>
                      Browse products
                    </Link>
                  }
                />
              </div>
            ) : null}

            {conversationsStatus === 'ready' && conversations.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {conversations.map((conversation) => {
                  const other = conversation.otherParticipant;
                  const name = getParticipantName(other);
                  const unread = Number(conversation.unreadCount) || 0;
                  const isActive = conversation.id === conversationId;
                  const preview = conversation.lastMessage
                    ? `${
                        conversation.lastMessage.senderId === user?.id ? 'You: ' : ''
                      }${conversation.lastMessage.body}`
                    : 'No messages yet';
                  return (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`${basePath}/${conversation.id}`)}
                        aria-current={isActive ? 'true' : undefined}
                        className={cx(
                          'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors',
                          isActive ? 'bg-brand-50/70' : 'hover:bg-slate-50',
                        )}
                      >
                        <Avatar size="md" name={name} src={other?.avatarUrl} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-bold text-slate-900">{name}</span>
                            {conversation.lastMessageAt ? (
                              <span className="shrink-0 text-[10px] font-medium text-slate-400">
                                {formatDateTime(conversation.lastMessageAt)}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 flex items-center justify-between gap-2">
                            <span
                              className={cx(
                                'truncate text-xs',
                                unread > 0 ? 'font-semibold text-slate-800' : 'text-slate-500',
                              )}
                            >
                              {preview}
                            </span>
                            {unread > 0 ? (
                              <span
                                className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-accent-500 px-1.5 text-[10px] font-bold leading-5 text-white"
                                aria-label={`${unread} unread message${unread === 1 ? '' : 's'}`}
                              >
                                {unread > 99 ? '99+' : unread}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </aside>

        <section
          aria-label="Conversation"
          className={cx(
            'flex min-h-[480px] min-w-0 flex-col md:min-h-0',
            showList ? 'hidden md:flex' : 'flex',
          )}
        >
          {!conversationId ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                <MessageCircle className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-bold text-slate-900">Select a conversation</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-600">
                Choose a conversation from the list to read messages and reply.
              </p>
            </div>
          ) : null}

          {conversationId && threadStatus === 'loading' ? <ThreadSkeleton /> : null}

          {conversationId && threadStatus === 'error' ? (
            <div className="p-5">
              <Link
                to={basePath}
                className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900 md:hidden"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to messages
              </Link>
              <Alert
                variant={threadError?.status === 404 ? 'info' : 'error'}
                title={
                  threadError?.status === 404
                    ? 'Conversation not found'
                    : "We couldn't load this conversation"
                }
              >
                {threadError?.status === 404
                  ? 'This conversation does not exist or does not belong to your account.'
                  : threadError?.message || 'Please try again.'}
                <div className="mt-3 flex flex-wrap gap-2">
                  {threadError?.status !== 404 ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => loadThread(conversationId)}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      Try again
                    </Button>
                  ) : null}
                  <Link
                    to={basePath}
                    className={buttonClasses({ variant: 'ghost', size: 'sm' })}
                  >
                    All conversations
                  </Link>
                </div>
              </Alert>
            </div>
          ) : null}

          {conversationId && threadStatus === 'ready' && activeConversation ? (
            <>
              <header className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
                <Link
                  to={basePath}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 md:hidden"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Avatar size="md" name={activeOtherName} src={activeOther?.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-sm font-extrabold text-slate-900">
                      {activeOtherName}
                    </h2>
                    {activeOther?.role === 'SALESPERSON' ? (
                      <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 ring-1 ring-inset ring-violet-600/20">
                        Salesperson
                      </span>
                    ) : null}
                  </div>
                  {activeOther?.role === 'SALESPERSON' && activeOther?.id ? (
                    <Link
                      to={`/salespeople/${activeOther.id}`}
                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:text-brand-900"
                    >
                      <Store className="h-3 w-3" aria-hidden="true" />
                      Visit storefront
                    </Link>
                  ) : null}
                </div>

                {activeProduct ? (
                  <Link
                    to={`/products/${activeProduct.id}`}
                    className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 transition-colors hover:bg-slate-100 sm:w-auto sm:max-w-[240px]"
                  >
                    <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-200">
                      {activeProduct.images?.[0]?.url ? (
                        <SafeImage
                          src={activeProduct.images[0].url}
                          alt={activeProduct.title}
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-slate-400">
                          <Store className="h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold text-slate-900">
                        {activeProduct.title}
                      </span>
                      <span className="block text-[11px] font-semibold text-brand-700">
                        {formatPrice(activeProduct.price)}
                      </span>
                    </span>
                  </Link>
                ) : null}
              </header>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50/60 px-4 py-4">
                {messagesLoading && messages.length === 0 ? (
                  <div role="status" className="py-8 text-center text-sm text-slate-500">
                    Loading messages…
                  </div>
                ) : null}
                {!messagesLoading && messages.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    No messages yet. Say hello to {activeOtherName}.
                  </p>
                ) : null}
                {messages.map((message) => {
                  const mine = message.isMine || message.senderId === user?.id;
                  return (
                    <div key={message.id} className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
                      <div className={cx('max-w-[85%] sm:max-w-[75%]', mine ? 'text-right' : 'text-left')}>
                        <div
                          className={cx(
                            'inline-block whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm',
                            mine
                              ? 'rounded-br-md bg-brand-700 text-white'
                              : 'rounded-bl-md border border-slate-200 bg-white text-slate-800',
                          )}
                        >
                          {message.body}
                        </div>
                        <p
                          className={cx(
                            'mt-1 flex items-center gap-1 px-1 text-[10px] text-slate-400',
                            mine ? 'justify-end' : 'justify-start',
                          )}
                        >
                          <time dateTime={message.createdAt}>
                            {formatDateTime(message.createdAt)}
                          </time>
                          {mine ? (
                            message.readAt ? (
                              <span
                                className="inline-flex items-center gap-0.5 text-emerald-600"
                                title={`Read ${formatDateTime(message.readAt)}`}
                              >
                                <CheckCheck className="h-3 w-3" aria-hidden="true" />
                                Seen
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5" title="Sent">
                                <Check className="h-3 w-3" aria-hidden="true" />
                                Sent
                              </span>
                            )
                          ) : null}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              <form onSubmit={handleSend} noValidate className="border-t border-slate-100 bg-white p-3 sm:p-4">
                {sendError ? (
                  <Alert variant="error" className="mb-3">
                    {sendError}
                  </Alert>
                ) : null}
                <label htmlFor="message-draft" className="sr-only">
                  Write a message
                </label>
                <div className="flex items-end gap-2">
                  <textarea
                    ref={textareaRef}
                    id="message-draft"
                    rows={2}
                    value={draft}
                    onChange={(event) => {
                      setDraft(event.target.value);
                      if (sendError) setSendError(null);
                    }}
                    onKeyDown={handleComposerKeyDown}
                    maxLength={MESSAGE_MAX}
                    placeholder={`Message ${activeOtherName}…`}
                    className="block max-h-32 min-h-[46px] flex-1 resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                    aria-describedby="message-draft-hint"
                  />
                  <Button
                    type="submit"
                    loading={sending}
                    loadingText="Sending…"
                    disabled={!draft.trim() || sending || messagesLoading}
                    aria-label="Send message"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    Send
                  </Button>
                </div>
                <p id="message-draft-hint" className="mt-1.5 text-right text-[10px] text-slate-400">
                  {draft.length} / {MESSAGE_MAX} · Enter to send, Shift + Enter for a new line
                </p>
              </form>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
