"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowUpRight, Building2, CircleDot, LoaderCircle, MessageCircle, RefreshCw, Search, Send, UserRound, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiMessage, chatApi, propertiesApi } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { useUnreadMessages } from "@/context/unread-messages-context";
import type { ChatMessage, Property } from "@/types/models";
import { useI18n } from "@/context/i18n-context";
import { priceOf } from "./property-presentation";
import styles from "./mobile-messenger.module.css";

type RoomContext = { property?: Property; lastMessage?: ChatMessage };

const messageDayKey = (value?: string) => value ? new Date(value).toDateString() : "";
const isSameDay = (first?: string, second?: string) => messageDayKey(first) === messageDayKey(second);

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => byId.set(message.id, message));
  return [...byId.values()].sort(
    (first, second) =>
      new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime(),
  );
}

function DateSeparator({ value }: { value: string }) {
  const { t, formatDate } = useI18n();
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const label = date.toDateString() === today.toDateString() ? t("messages.today") : date.toDateString() === yesterday.toDateString() ? t("messages.yesterday") : formatDate(date, { month: "short", day: "numeric" });
  return <div className="chat-day" aria-label={label}><span>{label}</span></div>;
}

export function ChatPanel({ selectedRoomId }: { selectedRoomId?: number }) {
  const { user } = useAuth();
  return <ChatPanelSession key={user?.id ?? "guest"} selectedRoomId={selectedRoomId} user={user} />;
}

function ChatPanelSession({ selectedRoomId, user }: { selectedRoomId?: number; user: ReturnType<typeof useAuth>["user"] }) {
  const { t, formatDate } = useI18n();
  const { rooms, loading, error: roomsError, socket, unreadByRoom, setActiveRoom, markRead, refreshRooms } = useUnreadMessages();
  const [active, setActive] = useState<number | undefined>(selectedRoomId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [context, setContext] = useState<Record<number, RoomContext>>({});
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [socketReady, setSocketReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState("");
  const activeRef = useRef<number | undefined>(undefined);
  const feedRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const shouldStickToBottom = useRef(true);
  const initializedFor = useRef("");
  const requestedPropertyIds = useRef(new Set<number>());

  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => () => setActiveRoom(undefined), [setActiveRoom]);

  useEffect(() => {
    if (loading) return;
    let mounted = true;
    let timer: number | undefined;
    if (!user) {
      initializedFor.current = "";
      timer = window.setTimeout(() => {
        setActive(undefined);
        setContext({});
      }, 0);
      return () => { mounted = false; if (timer != null) window.clearTimeout(timer); };
    }
    const initKey = `${user.id}:${selectedRoomId ?? ""}`;
    if (rooms.length) {
      if (initializedFor.current !== initKey) {
        const requestedRoom = selectedRoomId && rooms.some((room) => room.id === selectedRoomId)
          ? selectedRoomId
          : undefined;
        const initialRoom = requestedRoom ?? (window.matchMedia("(max-width: 767px)").matches ? undefined : rooms[0]?.id);
        timer = window.setTimeout(() => {
          if (!mounted) return;
          setActive(initialRoom);
          setActiveRoom(initialRoom);
          initializedFor.current = initKey;
        }, 0);
      }
      void Promise.all(rooms.map(async (room) => {
        let property = room.property;
        if (!property && !requestedPropertyIds.current.has(room.id)) {
          requestedPropertyIds.current.add(room.id);
          property = await propertiesApi.one(room.propertyId).catch(() => undefined);
        }
        return [room.id, { property, lastMessage: room.lastMessage }] as const;
      })).then((entries) => {
        if (mounted) setContext(Object.fromEntries(entries));
      });
    } else {
      if (initializedFor.current !== initKey) {
        timer = window.setTimeout(() => {
          if (!mounted) return;
          setActive(undefined);
          setActiveRoom(undefined);
          setContext({});
          initializedFor.current = initKey;
        }, 0);
      }
    }
    return () => { mounted = false; if (timer != null) window.clearTimeout(timer); };
  }, [loading, rooms, selectedRoomId, setActiveRoom, user]);

  useEffect(() => {
    if (!roomsError) return;
    const timer = window.setTimeout(() => setError(roomsError), 0);
    return () => window.clearTimeout(timer);
  }, [roomsError]);

  useEffect(() => {
    if (!active) return;
    const latest = rooms.find((room) => room.id === active)?.lastMessage;
    if (!latest) return;
    const timer = window.setTimeout(() => setMessages((current) => mergeMessages(current, [latest])), 0);
    return () => window.clearTimeout(timer);
  }, [active, rooms]);

  useEffect(() => {
    if (!active) {
      const timer = window.setTimeout(() => {
        setMessages([]);
        setMessagesLoading(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    let mounted = true;
    const loadingTimer = window.setTimeout(() => {
      setMessagesLoading(true);
      setError("");
    }, 0);
    chatApi.messages(active)
      .then((items) => {
        if (!mounted) return;
        setMessages(items);
        setContext((current) => ({
          ...current,
          [active]: { ...current[active], lastMessage: items.at(-1) },
        }));
        markRead(active);
      })
      .catch((reason) => mounted && setError(apiMessage(reason)))
      .finally(() => {
        window.clearTimeout(loadingTimer);
        if (mounted) setMessagesLoading(false);
      });
    const socketReadyTimer = window.setTimeout(() => setSocketReady(Boolean(socket?.connected)), 0);
    return () => {
      mounted = false;
      window.clearTimeout(loadingTimer);
      window.clearTimeout(socketReadyTimer);
    };
  }, [active, markRead, socket]);

  useEffect(() => {
    let mounted = true;
    if (!socket) return;
    const onConnect = () => {
      if (!mounted) return;
      setSocketReady(true);
      setError("");
      const currentRoom = activeRef.current;
      if (currentRoom) {
        void chatApi.messages(currentRoom).then((items) => {
          if (mounted && activeRef.current === currentRoom) setMessages((current) => mergeMessages(current, items));
        }).catch(() => undefined);
      }
    };
    const onDisconnect = () => {
      if (!mounted) return;
      setSocketReady(false);
    };
    const onConnectError = () => {
      if (!mounted) return;
      setSocketReady(false);
      setError(t("messages.connectionFailed"));
    };
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    if (socket.connected) onConnect();
    return () => {
      mounted = false;
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
    };
  }, [socket, t]);

  useEffect(() => {
    const textarea = composerRef.current;
    if (!textarea) return;
    textarea.style.height = "0px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 144)}px`;
  }, [text]);

  useEffect(() => {
    const shell = shellRef.current;
    const viewport = window.visualViewport;
    if (!shell || !viewport) return;

    let frame = 0;
    const updateViewport = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const top = Math.max(0, shell.getBoundingClientRect().top - viewport.offsetTop);
        shell.style.setProperty("--chat-mobile-height", `${Math.max(240, viewport.height - top)}px`);
      });
    };

    updateViewport();
    viewport.addEventListener("resize", updateViewport);
    viewport.addEventListener("scroll", updateViewport);
    window.addEventListener("orientationchange", updateViewport);
    return () => {
      window.cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", updateViewport);
      viewport.removeEventListener("scroll", updateViewport);
      window.removeEventListener("orientationchange", updateViewport);
      shell.style.removeProperty("--chat-mobile-height");
    };
  }, [active]);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || (!shouldStickToBottom.current && messages.length)) return;
    feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
  }, [messages, active]);

  const formatMessageTime = (value?: string) =>
    value ? formatDate(value, { hour: "2-digit", minute: "2-digit" }) : "";
  const orderedRooms = useMemo(
    () => [...rooms].sort((first, second) => {
      const firstDate = context[first.id]?.lastMessage?.createdAt || first.createdAt || "";
      const secondDate = context[second.id]?.lastMessage?.createdAt || second.createdAt || "";
      return new Date(secondDate).getTime() - new Date(firstDate).getTime();
    }),
    [context, rooms],
  );
  const filteredRooms = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    if (!needle) return orderedRooms;
    return orderedRooms.filter((room) => {
      const roomContext = context[room.id];
      const peer = room.ownerId === user?.id ? room.client : room.owner;
      return [peer?.name, roomContext?.property?.title, roomContext?.lastMessage?.text]
        .some((value) => value?.toLocaleLowerCase().includes(needle));
    });
  }, [context, orderedRooms, search, user?.id]);
  const activeRoom = useMemo(() => rooms.find((room) => room.id === active), [active, rooms]);
  const activeContext = active ? context[active] : undefined;
  const activeTitle = activeContext?.property?.title || (activeRoom ? `#${activeRoom.propertyId}` : "");
  const activePeer = activeRoom
    ? activeRoom.ownerId === user?.id
      ? activeRoom.client
      : activeRoom.owner
    : undefined;
  const activePeerName = activePeer?.name || t("messages.participant");
  const activePeerImage = activePeer?.image?.url;
  const selectRoom = (roomId: number) => {
    shouldStickToBottom.current = true;
    setActive(roomId);
    setError("");
    setActiveRoom(roomId);
  };
  const retryRooms = async () => {
    setError("");
    try { await refreshRooms(); } catch (reason) { setError(apiMessage(reason)); }
  };
  const send = (event: React.FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    if (!active || !body || !socket || !socket.connected || sending) return;

    setSending(true);
    setError("");
    socket.timeout(10_000).emit(
      "sendMessage",
      { roomId: active, text: body },
      (sendError: Error | null, message?: ChatMessage) => {
        setSending(false);
        if (sendError || !message?.id) {
          setError(t("messages.sendFailed"));
          return;
        }

        setText("");
        shouldStickToBottom.current = true;
        setContext((current) => ({
          ...current,
          [message.roomId]: {
            ...current[message.roomId],
            lastMessage: message,
          },
        }));
        setMessages((current) => mergeMessages(current, [message]));
      },
    );
  };
  const handleFeedScroll = () => {
    const feed = feedRef.current;
    if (!feed) return;
    shouldStickToBottom.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 96;
  };

  return <div ref={shellRef} className={`${styles.messenger} chat-shell ${active ? "has-active-chat" : ""}`}>
    <aside className="chat-sidebar" aria-label={t("messages.conversations")}>
      <div className="chat-sidebar-head">
        <div><p className="eyebrow">{t("messages.conversations")}</p><h1>{t("messages.title")}</h1><p className="chat-sidebar-copy">{t("messages.conversationCount", { count: rooms.length })}</p></div>
        <span className="chat-room-count" aria-label={t("messages.conversationCount", { count: rooms.length })}>{rooms.length}</span>
      </div>
      {!loading && rooms.length > 0 && <label className="chat-search">
        <Search size={16} aria-hidden="true"/>
        <span className="sr-only">{t("messages.searchConversations")}</span>
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("messages.searchConversations")}/>
        {search && <button type="button" onClick={() => setSearch("")} aria-label={t("messages.clearSearch")}><X size={15}/></button>}
      </label>}
      <div className="chat-room-list" aria-label={t("messages.conversations")}>
        {loading && [1, 2, 3].map((item) => <div className="chat-room-skeleton" key={item}/>) }
        {!loading && filteredRooms.map((room) => {
          const roomContext = context[room.id];
          const propertyImage = roomContext?.property?.images?.[0]?.url;
          const propertyTitle = roomContext?.property?.title || `#${room.propertyId}`;
          const peer = room.ownerId === user?.id ? room.client : room.owner;
          const peerName = peer?.name || t("messages.participant");
          const peerImage = peer?.image?.url;
          return <button key={room.id} type="button" onClick={() => selectRoom(room.id)} className={`chat-room ${active === room.id ? "is-active" : ""}`} aria-pressed={active === room.id}>
            <span className="chat-room-thumb">
              {peerImage ? <Image src={peerImage} alt="" fill sizes="48px" unoptimized/> : <UserRound size={18}/>} 
              <span className="chat-room-property-thumb">{propertyImage ? <Image src={propertyImage} alt="" fill sizes="19px" unoptimized/> : <Building2 size={9}/>}</span>
            </span>
            <span className="chat-room-copy">
              <span className="chat-room-title"><strong title={peerName}>{peerName}</strong><time>{formatMessageTime(roomContext?.lastMessage?.createdAt)}</time>{unreadByRoom[room.id] ? <span className="chat-room-unread-dot" aria-label={t("messages.unreadCount", { count: unreadByRoom[room.id] })} title={t("messages.unreadCount", { count: unreadByRoom[room.id] })} /> : null}</span>
              <span title={propertyTitle}>{propertyTitle}</span>
              <p className={unreadByRoom[room.id] ? "is-unread" : ""}>{roomContext?.lastMessage?.text || t("messages.noMessages")}</p>
            </span>
          </button>;
        })}
        {!loading && rooms.length > 0 && filteredRooms.length === 0 && <div className="chat-search-empty"><Search size={21}/><strong>{t("messages.noSearchResults")}</strong></div>}
      </div>
      {!loading && error && !active && <div className="chat-sidebar-error" role="alert"><p>{error}</p><button type="button" onClick={() => void retryRooms()}><RefreshCw size={14}/>{t("common.tryAgain")}</button></div>}
      {!loading && !rooms.length && !error && <div className="chat-empty-list"><MessageCircle size={24}/><strong>{t("messages.noConversations")}</strong><p>{t("messages.noConversationsCopy")}</p></div>}
    </aside>

    <section className="chat-main" aria-label={t("messages.title")}>
      <header className="chat-main-header">
        <div className="chat-header-identity">
          <button type="button" onClick={() => { setActive(undefined); setActiveRoom(undefined); setError(""); }} className="chat-back-button" aria-label={t("messages.backToConversations")}><ArrowLeft size={18}/></button>
          <span className="chat-header-thumbnail">{activePeerImage ? <Image src={activePeerImage} alt="" fill sizes="42px" unoptimized/> : <UserRound size={20}/>}</span>
          <div className="min-w-0"><h2 title={activePeerName}>{active ? activePeerName : t("messages.title")}</h2><p>{active ? activeTitle : t("messages.selectConversation")}</p></div>
        </div>
        {activeRoom && activeContext?.property && <Link href={`/properties/${activeRoom.propertyId}`} className="chat-property-link">
          <span>{activeContext.property.images?.[0]?.url ? <Image src={activeContext.property.images[0].url} alt="" fill sizes="34px" unoptimized/> : <Building2 size={15}/>}</span>
          <span className="chat-property-copy"><strong>{activeTitle}</strong><small>{priceOf(activeContext.property)}</small></span>
          <ArrowUpRight size={15}/>
        </Link>}
      </header>

      {active && <div className={`chat-connection ${socketReady ? "is-connected" : ""}`} role="status"><span/>{socketReady ? t("messages.connected") : t("messages.reconnecting")}</div>}

      <div ref={feedRef} onScroll={handleFeedScroll} className="chat-messages" aria-live="polite">
        {error && <p className="chat-error">{error}</p>}
        {!active && !error && <div className="chat-empty-state"><MessageCircle size={30}/><h2>{t("messages.title")}</h2><p>{t("messages.selectConversation")}</p></div>}
        {active && messagesLoading && <div className="chat-empty-state" role="status"><LoaderCircle className="chat-send-spinner" size={24}/><p>{t("common.loading")}</p></div>}
        {active && !messagesLoading && !messages.length && !error && <div className="chat-empty-state"><CircleDot size={27}/><h2>{t("messages.noMessages")}</h2><p>{t("messages.messageOwner")}</p></div>}
        {messages.map((message, index) => {
          const mine = message.senderId === user?.id;
          const previous = messages[index - 1];
          const next = messages[index + 1];
          const previousSameSender = previous?.senderId === message.senderId && isSameDay(previous?.createdAt, message.createdAt);
          const nextSameSender = next?.senderId === message.senderId && isSameDay(next?.createdAt, message.createdAt);
          const showDay = !previous || !isSameDay(previous.createdAt, message.createdAt);
          return <div className={`chat-message-group ${mine ? "is-own" : ""} ${previousSameSender ? "is-continuation" : ""} ${nextSameSender ? "has-next" : ""}`} key={message.id}>
            {showDay && <DateSeparator value={message.createdAt}/>}
            <div className={`chat-message ${mine ? "is-own" : ""}`}><div className="chat-bubble"><p>{message.text}</p><time dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time></div></div>
          </div>;
        })}
      </div>

      <form onSubmit={send} className="chat-composer" aria-busy={sending}>
        <textarea ref={composerRef} disabled={!active || sending} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} rows={1} maxLength={2000} placeholder={active ? t("messages.typeMessage") : t("messages.chooseConversationFirst")} aria-label={t("messages.typeMessage")}/>
        <button type="submit" disabled={!active || !socketReady || !text.trim() || sending} className="chat-send" aria-label={sending ? t("messages.sending") : t("messages.send")}>{sending ? <LoaderCircle className="chat-send-spinner" size={18}/> : <Send size={18}/>}<span>{sending ? t("messages.sending") : t("messages.send")}</span></button>
      </form>
    </section>
  </div>;
}
