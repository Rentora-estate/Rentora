"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowUpRight, Building2, CircleDot, LoaderCircle, MessageCircle, RefreshCw, Search, Send, UserRound, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { apiMessage, chatApi, getSocketServerUrl, propertiesApi } from "@/lib/api";
import { getUserToken } from "@/lib/auth-session";
import { useAuth } from "@/context/auth-context";
import type { ChatMessage, ChatRoom, Property } from "@/types/models";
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
  const { user, refresh, sessionVersion } = useAuth();
  const { t, formatDate } = useI18n();
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [active, setActive] = useState<number | undefined>(selectedRoomId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [context, setContext] = useState<Record<number, RoomContext>>({});
  const [unread, setUnread] = useState<Record<number, number>>({});
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [socketReady, setSocketReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadVersion, setLoadVersion] = useState(0);
  const [search, setSearch] = useState("");
  const socketRef = useRef<Socket | null>(null);
  const activeRef = useRef<number | undefined>(undefined);
  const feedRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const shouldStickToBottom = useRef(true);

  useEffect(() => { activeRef.current = active; }, [active]);

  useEffect(() => {
    let mounted = true;
    const token = getUserToken();

    if (!user || !token) {
      const authTimer = window.setTimeout(() => {
        setLoading(false);
        void refresh();
      }, 0);
      return () => {
        mounted = false;
        window.clearTimeout(authTimer);
      };
    }

    const loadingTimer = window.setTimeout(() => {
      setLoading(true);
      setError("");
    }, 0);
    chatApi.rooms().then((data) => {
      if (!mounted) return;
      setRooms(data);
      const requestedRoom = selectedRoomId && data.some((room) => room.id === selectedRoomId)
        ? selectedRoomId
        : undefined;
      const initialRoom = requestedRoom ?? (window.matchMedia("(max-width: 767px)").matches ? undefined : data[0]?.id);
      setActive(initialRoom);
      void Promise.all(data.map(async (room) => {
        const property = room.property
          ? room.property
          : await propertiesApi.one(room.propertyId).catch(() => undefined);
        return [room.id, { property, lastMessage: room.lastMessage }] as const;
      })).then((entries) => {
        if (mounted) setContext(Object.fromEntries(entries));
      });
    }).catch((reason) => mounted && setError(apiMessage(reason))).finally(() => {
      window.clearTimeout(loadingTimer);
      if (mounted) setLoading(false);
    });
    return () => {
      mounted = false;
      window.clearTimeout(loadingTimer);
    };
  }, [loadVersion, refresh, selectedRoomId, sessionVersion, user]);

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
      })
      .catch((reason) => mounted && setError(apiMessage(reason)))
      .finally(() => {
        window.clearTimeout(loadingTimer);
        if (mounted) setMessagesLoading(false);
      });
    const unreadTimer = window.setTimeout(() => setUnread((current) => ({ ...current, [active]: 0 })), 0);
    const socket = socketRef.current;
    if (socket?.connected) {
      setSocketReady(false);
      socket.timeout(10_000).emit("joinRoom", active, (joinError: Error | null) => {
        if (!mounted || activeRef.current !== active) return;
        setSocketReady(!joinError);
        if (joinError) setError(t("messages.connectionFailed"));
      });
    }
    return () => {
      mounted = false;
      window.clearTimeout(loadingTimer);
      window.clearTimeout(unreadTimer);
    };
  }, [active, t]);

  useEffect(() => {
    if (!rooms.length) return;
    let mounted = true;
    const token = getUserToken();
    if (!token) {
      void refresh();
      return;
    }
    const socket = io(getSocketServerUrl(), {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;
    const joinRooms = () => {
      const currentRoom = activeRef.current;
      rooms.forEach((room) => {
        if (room.id !== currentRoom) socket.emit("joinRoom", room.id);
      });
    };
    const joinActiveRoom = () => {
      const currentRoom = activeRef.current;
      if (!currentRoom) return;
      socket.timeout(10_000).emit("joinRoom", currentRoom, (joinError: Error | null) => {
        if (!mounted || activeRef.current !== currentRoom) return;
        setSocketReady(!joinError);
        if (joinError) setError(t("messages.connectionFailed"));
      });
    };
    const onConnect = () => {
      if (!mounted) return;
      setSocketReady(false);
      setError("");
      joinRooms();
      joinActiveRoom();
      const currentRoom = activeRef.current;
      if (currentRoom) {
        void chatApi.messages(currentRoom).then((items) => {
          if (mounted && activeRef.current === currentRoom) {
            setMessages((current) => mergeMessages(current, items));
          }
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
    const onMessage = (message: ChatMessage) => {
      setContext((current) => ({ ...current, [message.roomId]: { ...current[message.roomId], lastMessage: message } }));
      if (message.roomId !== activeRef.current) {
        setUnread((current) => ({ ...current, [message.roomId]: (current[message.roomId] || 0) + 1 }));
        return;
      }
      setMessages((current) => mergeMessages(current, [message]));
    };
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("newMessage", onMessage);
    if (socket.connected) onConnect();
    return () => {
      mounted = false;
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("newMessage", onMessage);
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [refresh, rooms, sessionVersion, t, user?.id]);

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
    setUnread((current) => ({ ...current, [roomId]: 0 }));
  };
  const retryRooms = async () => {
    setLoading(true);
    setError("");

    await refresh();

    if (!getUserToken()) {
      setLoading(false);
      return;
    }

    setLoadVersion((version) => version + 1);
  };
  const send = (event: React.FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    const socket = socketRef.current;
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
              <span className="chat-room-title"><strong title={peerName}>{peerName}</strong><time>{formatMessageTime(roomContext?.lastMessage?.createdAt)}</time></span>
              <span title={propertyTitle}>{propertyTitle}</span>
              <p>{roomContext?.lastMessage?.text || t("messages.noMessages")}</p>
            </span>
            {unread[room.id] ? <b className="chat-unread">{unread[room.id]}</b> : null}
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
          <button type="button" onClick={() => { setActive(undefined); setError(""); }} className="chat-back-button" aria-label={t("messages.backToConversations")}><ArrowLeft size={18}/></button>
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
