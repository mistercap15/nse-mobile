import React, { useEffect, useRef, useState } from "react";
import { Animated, Text, View } from "react-native";
import { marketLabel, statusLine } from "@/lib/boardGeometry";
import type { BoardPayload } from "@/lib/board";
import { useColors, useReducedMotion } from "@/lib/theme";

// The navigation title sits outside the screen's render, so the screen
// publishes the payload it already polled. A second useQuery here would
// fight the screen for the same cache key.
let current: BoardPayload | null = null;
const listeners = new Set<() => void>();

export function publishBoardStatus(board: BoardPayload | undefined) {
  current = board ?? null;
  listeners.forEach((fn) => fn());
}

function usePublishedBoard(): BoardPayload | null {
  const [board, setBoard] = useState(current);
  useEffect(() => {
    const fn = () => setBoard(current);
    listeners.add(fn);
    setBoard(current);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return board;
}

export function LiveDot({ live, color }: { live: boolean; color: string }) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!live || reduced) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.3, duration: 720, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 720, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [live, opacity, reduced]);
  return (
    <Animated.View
      style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, opacity }}
    />
  );
}

export function LiveHeaderTitle() {
  const c = useColors();
  const board = usePublishedBoard();
  const live = marketLabel(board?.market_state).live;
  const color = live ? c.green : board?.market_state === "pre_open" ? c.amber : board ? c.dim : c.muted;
  const sub = statusLine(board);
  return (
    <View style={{ alignItems: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <LiveDot live={live} color={color} />
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "800", letterSpacing: 0.2 }}>
          Live Board
        </Text>
      </View>
      {sub ? (
        <Text style={{ color: c.dim, fontSize: 10, fontWeight: "700", marginTop: 1 }}>{sub}</Text>
      ) : null}
    </View>
  );
}
