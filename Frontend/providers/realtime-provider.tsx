"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import type { ReactNode } from "react";
import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel
} from "@microsoft/signalr";
import { useAuth } from "./auth-provider";

type ConnectionStatus = "disconnected" | "connecting" | "connected" | "reconnecting";
type RealtimeHandler = (payload: unknown) => void;

interface RealtimeContextValue {
  status: ConnectionStatus;
  error: string | null;
  subscribe: (eventName: string, handler: RealtimeHandler) => () => void;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);
const realtimeEvents = [
  "NewOrder",
  "LowStock",
  "NotificationReceived",
  "NotificationsChanged",
  "OrderStatusChanged"
] as const;
const useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";

function getApiBaseUrl() {
  return (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5274").replace(/\/+$/, "");
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const accessTokenRef = useRef(accessToken);
  const isEligible = !useMock && Boolean(accessToken) && !session?.mustChangePassword;
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [error, setError] = useState<string | null>(null);
  const handlersRef = useRef(new Map<string, Set<RealtimeHandler>>());

  const subscribe = useCallback((eventName: string, handler: RealtimeHandler) => {
    let handlers = handlersRef.current.get(eventName);
    if (!handlers) {
      handlers = new Set();
      handlersRef.current.set(eventName, handlers);
    }
    handlers.add(handler);

    return () => {
      handlers?.delete(handler);
      if (handlers?.size === 0) handlersRef.current.delete(eventName);
    };
  }, []);

  useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  useEffect(() => {
    if (!isEligible || !accessTokenRef.current) return;

    let active = true;
    const connection = new HubConnectionBuilder()
      .withUrl(`${getApiBaseUrl()}/hubs/live-events`, {
        accessTokenFactory: () => accessTokenRef.current ?? ""
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.None)
      .build();

    for (const eventName of realtimeEvents) {
      connection.on(eventName, (payload: unknown) => {
        handlersRef.current.get(eventName)?.forEach((handler) => handler(payload));
      });
    }

    connection.onreconnecting((cause) => {
      if (!active) return;
      setStatus("reconnecting");
      setError(cause?.message ?? null);
    });
    connection.onreconnected(() => {
      if (!active) return;
      setStatus("connected");
      setError(null);
    });
    connection.onclose((cause) => {
      if (!active) return;
      setStatus("disconnected");
      setError(cause?.message ?? null);
    });

    const startTimer = window.setTimeout(() => {
      if (!active) return;
      setStatus("connecting");
      setError(null);
      void connection.start()
        .then(() => {
          if (active && connection.state === HubConnectionState.Connected) {
            setStatus("connected");
          }
        })
        .catch((cause: unknown) => {
          if (!active) return;
          setStatus("disconnected");
          setError(cause instanceof Error ? cause.message : "Không thể kết nối realtime.");
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(startTimer);
      if (connection.state !== HubConnectionState.Disconnected) {
        void connection.stop();
      }
    };
  }, [isEligible, session?.userId]);

  const value = useMemo(
    () => ({
      status: isEligible ? status : "disconnected",
      error: isEligible ? error : null,
      subscribe
    }),
    [error, isEligible, status, subscribe]
  );
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtimeEvents<T>(
  eventName: string,
  handler: (payload: T) => void
) {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error("useRealtimeEvents phải được sử dụng bên trong RealtimeProvider.");
  }
  const subscribe = context.subscribe;

  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(
    () => subscribe(eventName, (payload) => handlerRef.current(payload as T)),
    [eventName, subscribe]
  );
}

export function useRealtimeStatus() {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error("useRealtimeStatus phải được sử dụng bên trong RealtimeProvider.");
  }

  return { status: context.status, error: context.error };
}
