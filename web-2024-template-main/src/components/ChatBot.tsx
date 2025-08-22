import { useEffect, useMemo, useRef, useState } from "react";
import styled from "styled-components";
import useLocalStorageState from "use-local-storage-state";

type ChatRole = "user" | "bot";

interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  timestamp: number;
}

const Page = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #0a0f24;
  color: #e5e7eb;
  padding: 24px;
  box-sizing: border-box;
  font-family: system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial,
    "Apple Color Emoji", "Segoe UI Emoji";
`;

const ChatCard = styled.div`
  width: 100%;
  max-width: 840px;
  background: #0b1021;
  border-radius: 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #1c2447;
`;

const Header = styled.div`
  padding: 14px 16px;
  border-bottom: 1px solid #1c2447;
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Title = styled.h2`
  margin: 0;
  font-size: 16px;
  color: #f8fafc;
`;

const Actions = styled.div`
  display: flex;
  gap: 8px;
`;

const SmallButton = styled.button`
  background: #334155;
  color: #e5e7eb;
  border: 1px solid #1f2937;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.2s ease;
  &:hover {
    background: #3b425a;
  }
  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
`;

const Messages = styled.div`
  height: 60vh;
  min-height: 380px;
  max-height: 65vh;
  overflow: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const MessageRow = styled.div<{ $role: ChatRole }>`
  display: flex;
  justify-content: ${(p) => (p.$role === "user" ? "flex-end" : "flex-start")};
`;

const Bubble = styled.div<{ $role: ChatRole }>`
  max-width: 75%;
  background: ${(p) => (p.$role === "user" ? "#2563eb" : "#182444")};
  color: ${(p) => (p.$role === "user" ? "#ffffff" : "#e5e7eb")};
  padding: 10px 12px;
  border-radius: 12px;
  border-top-${(p) => (p.$role === "user" ? "left" : "right")}-radius: 4px;
  white-space: pre-wrap;
  word-wrap: break-word;
  line-height: 1.35;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.25);
`;

const Footer = styled.form`
  display: flex;
  gap: 10px;
  border-top: 1px solid #1c2447;
  padding: 12px;
`;

const TextArea = styled.textarea`
  flex: 1;
  resize: none;
  background: #0b1021;
  color: #e5e7eb;
  border: 1px solid #1f2937;
  border-radius: 10px;
  padding: 10px 12px;
  min-height: 44px;
  max-height: 160px;
  outline: none;
  font-size: 14px;
  line-height: 1.35;
`;

const SendButton = styled.button`
  background: #10b981;
  color: #06241a;
  border: none;
  border-radius: 10px;
  padding: 0 16px;
  min-width: 110px;
  font-weight: 600;
  cursor: pointer;
  &:disabled {
    background: #0b3b2f;
    color: #3a8f77;
    cursor: not-allowed;
  }
`;

function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function basicBotLogic(input: string): string {
  const text = input.trim().toLowerCase();

  if (!text) return "Я не расслышал вопрос. Напишите ещё раз, пожалуйста.";

  const includes = (v: string) => text.includes(v);

  if (includes("привет") || includes("здравств") || includes("hi") || includes("hello")) {
    return "Привет! Я простой чат-бот. Задайте вопрос или попросите показать примеры.";
  }

  if (includes("помощ") || includes("что умеешь") || includes("help")) {
    return [
      "Вот что я умею:",
      "• Поприветствовать и поддержать беседу",
      "• Рассказать текущее время и дату",
      "• Немного пошутить",
      "• Эхо-ответить и перефразировать ваш запрос",
    ].join("\n");
  }

  if (includes("время") || includes("time")) {
    const now = new Date();
    return `Сейчас ${now.toLocaleTimeString()}.`;
  }

  if (includes("дата") || includes("сегодня")) {
    const now = new Date();
    return `Сегодня ${now.toLocaleDateString()}.`;
  }

  if (includes("как дела") || includes("как ты")) {
    return "В порядке! Готов отвечать на ваши вопросы. А как у вас?";
  }

  if (includes("анекдот") || includes("шутк")) {
    const jokes = [
      "Программист пришёл в магазин: 'Дайте мне чайник... И если есть, то и чай.'",
      "— Сколько программистов нужно, чтобы вкрутить лампочку? — Ни одного, это аппаратная проблема.",
      "Баг – это не ошибка. Это неожиданная фича!",
    ];
    return jokes[Math.floor(Math.random() * jokes.length)];
  }

  // Default echo-like response
  if (text.length < 160) {
    return `Вы спросили: "${input.trim()}"\nМой ответ: интересная тема! Могу попытаться помочь — уточните детали.`;
  }
  return "Это довольно длинный запрос. Можете уточнить, какие именно части самые важные?";
}

export default function ChatBot() {
  const [messages, setMessages] = useLocalStorageState<ChatMessage[]>(
    "chat_history",
    { defaultValue: [] }
  );
  const [draft, setDraft] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  // Derived title
  const conversationTitle = useMemo(() => {
    const firstUser = messages.find((m) => m.role === "user");
    return firstUser ? firstUser.content.slice(0, 42) : "Чат-бот";
  }, [messages]);

  useEffect(() => {
    if (messages.length === 0) {
      const hello: ChatMessage = {
        id: generateId(),
        role: "bot",
        content:
          "Привет! Я демо-чат-бот без сервера. Спроси про время, дату, шутку или просто напиши что-нибудь.",
        timestamp: Date.now(),
      };
      setMessages([hello]);
    }
  }, []);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    textAreaRef.current?.focus();
  }, []);

  const clearChat = () => setMessages([]);

  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || isTyping) return;

    const userMsg: ChatMessage = {
      id: generateId(),
      role: "user",
      content: text,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft("");

    setIsTyping(true);
    // Simulate thinking
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 600));
    const botText = basicBotLogic(text);
    await new Promise((r) => setTimeout(r, 200 + Math.random() * 400));
    const botMsg: ChatMessage = {
      id: generateId(),
      role: "bot",
      content: botText,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, botMsg]);
    setIsTyping(false);
  };

  const onSubmit: React.FormEventHandler = (e) => {
    e.preventDefault();
    void sendMessage();
  };

  const onKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  return (
    <Page>
      <ChatCard>
        <Header>
          <Title>{conversationTitle}</Title>
          <Actions>
            <SmallButton onClick={clearChat} type="button">Очистить</SmallButton>
            <SmallButton
              onClick={() => {
                setDraft((t) => (t ? `${t}\nПример: расскажи шутку` : "Пример: расскажи шутку"));
                textAreaRef.current?.focus();
              }}
              type="button"
            >
              Пример
            </SmallButton>
          </Actions>
        </Header>

        <Messages aria-live="polite">
          {messages.map((m) => (
            <MessageRow key={m.id} $role={m.role}>
              <Bubble $role={m.role}>
                {m.content}
                <div style={{ opacity: 0.6, fontSize: 11, marginTop: 6 }}>
                  {formatTime(m.timestamp)}
                </div>
              </Bubble>
            </MessageRow>
          ))}
          {isTyping && (
            <MessageRow $role="bot">
              <Bubble $role="bot">Печатаю…</Bubble>
            </MessageRow>
          )}
          <div ref={listEndRef} />
        </Messages>

        <Footer onSubmit={onSubmit}>
          <TextArea
            ref={textAreaRef}
            placeholder="Напишите сообщение и нажмите Enter (Shift+Enter — новая строка)"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
          />
          <SendButton type="submit" disabled={!draft.trim() || isTyping}>
            Отправить
          </SendButton>
        </Footer>
      </ChatCard>
    </Page>
  );
}

