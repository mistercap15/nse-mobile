import React, { useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Radius, Spacing, Type, useColors, useIsDark } from "@/lib/theme";

// Six-digit PIN vault. Glowing dots show progress; the circular glass keypad
// is the primary entry. A hidden TextInput stays mounted so a hardware
// keyboard or paste still works, and so the OS number pad remains available.

const LENGTH = 6;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"] as const;

export function PinInput({
  onComplete,
  disabled,
  error,
}: {
  onComplete: (pin: string) => void;
  disabled?: boolean;
  error?: boolean;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const [value, setValue] = useState("");
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (error) setValue("");
  }, [error]);

  const apply = (digits: string) => {
    if (disabled) return;
    const next = digits.replace(/\D/g, "").slice(0, LENGTH);
    setValue(next);
    if (next.length === LENGTH) onComplete(next);
  };

  const tap = (key: string) => {
    if (disabled || !key) return;
    void Haptics.selectionAsync().catch(() => {});
    if (key === "⌫") {
      apply(value.slice(0, -1));
      return;
    }
    apply(value + key);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.dots}>
        {Array.from({ length: LENGTH }, (_, i) => {
          const filled = i < value.length;
          return (
            <View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor: error ? c.red : filled ? c.accent : c.surface,
                  borderColor: error ? c.red : filled ? c.accent : c.borderStrong,
                  shadowColor: filled ? c.accent : "transparent",
                  shadowOpacity: filled ? 0.7 : 0,
                  shadowRadius: filled ? 8 : 0,
                  shadowOffset: { width: 0, height: 0 },
                },
              ]}
            />
          );
        })}
      </View>

      <View style={styles.pad}>
        {KEYS.map((key, idx) => (
          <Pressable
            key={`${key}-${idx}`}
            disabled={!key || disabled}
            onPress={() => tap(key)}
            accessibilityLabel={key === "⌫" ? "Delete" : key || undefined}
            style={({ pressed }) => [
              styles.key,
              {
                borderColor: key ? c.border : "transparent",
                backgroundColor: key ? (pressed ? c.cardElevated : c.surface) : "transparent",
                opacity: disabled ? 0.45 : 1,
                transform: [{ scale: pressed && key ? 0.96 : 1 }],
              },
            ]}
          >
            <Text style={{ color: c.text, fontSize: 18, fontWeight: "700", ...Type.numeric }}>{key}</Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={apply}
        keyboardType="number-pad"
        maxLength={LENGTH}
        editable={!disabled}
        caretHidden
        selectionColor="transparent"
        underlineColorAndroid="transparent"
        importantForAutofill="no"
        autoComplete="off"
        contextMenuHidden
        accessibilityLabel="Enter your six digit PIN"
        style={styles.overlay}
      />
      <Pressable
        onPress={() => {
          Keyboard.dismiss();
          inputRef.current?.focus();
        }}
        style={{ marginTop: Spacing.sm }}
      >
        <Text style={{ color: c.dim, fontSize: 11, textAlign: "center" }}>
          {isDark ? "Glass vault · 6 digits" : "Porcelain vault · 6 digits"}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: "center", paddingVertical: Spacing.sm, width: "100%", maxWidth: 280 },
  dots: { flexDirection: "row", gap: 12, justifyContent: "center", marginBottom: Spacing.lg },
  dot: {
    width: 13,
    height: 13,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  pad: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
  },
  key: {
    width: 64,
    height: 52,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  overlay: { position: "absolute", width: 1, height: 1, opacity: 0 },
});
