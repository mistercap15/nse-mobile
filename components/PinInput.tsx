import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Radius, Spacing, Type, useColors } from "@/lib/theme";

// Six-digit PIN vault. Glowing dots show progress; the circular glass keypad
// is the primary entry. A hidden TextInput keeps hardware-keyboard entry
// available without opening a second software keyboard or resizing the gate.

const LENGTH = 6;
const KEY_ROWS = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["", "0", "⌫"]] as const;

export function PinInput({
  onComplete,
  disabled,
  error,
  compact = false,
}: {
  onComplete: (pin: string) => void;
  disabled?: boolean;
  error?: boolean;
  compact?: boolean;
}) {
  const c = useColors();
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
    if (key === "⌫") {
      apply(value.slice(0, -1));
      return;
    }
    apply(value + key);
  };

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={[styles.dots, compact && styles.dotsCompact]}>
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

      <View style={[styles.pad, compact && styles.padCompact]}>
        {KEY_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.keyRow}>
            {row.map((key, idx) => (
              <Pressable
                key={`${key}-${idx}`}
                disabled={!key || disabled}
                onPress={() => tap(key)}
                accessibilityLabel={key === "⌫" ? "Delete" : key || undefined}
                style={({ pressed }) => [
                  styles.key,
                  compact && styles.keyCompact,
                  {
                    borderColor: key ? c.border : "transparent",
                    backgroundColor: key ? (pressed ? c.surface : "transparent") : "transparent",
                    opacity: disabled ? 0.45 : 1,
                    transform: [{ scale: pressed && key ? 0.96 : 1 }],
                  },
                ]}
              >
                <Text style={{ color: c.text, fontSize: 18, fontWeight: "700", ...Type.numeric }}>{key}</Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={apply}
        keyboardType="number-pad"
        showSoftInputOnFocus={false}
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
        onPress={() => inputRef.current?.focus()}
        accessibilityLabel="Focus PIN input for hardware keyboard"
        style={{ marginTop: compact ? Spacing.xs : Spacing.sm }}
      >
        <Text style={{ color: c.dim, fontSize: 11, textAlign: "center" }}>6-digit vault</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: "center", paddingVertical: Spacing.sm, width: "100%", maxWidth: 280 },
  wrapCompact: { paddingVertical: Spacing.xs },
  dots: { flexDirection: "row", gap: 12, justifyContent: "center", marginBottom: Spacing.md },
  dotsCompact: { marginBottom: Spacing.sm },
  dot: {
    width: 13,
    height: 13,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  pad: { gap: 8 },
  padCompact: { gap: 6 },
  keyRow: { flexDirection: "row", justifyContent: "center", gap: 10 },
  key: {
    width: 64,
    height: 52,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  keyCompact: { width: 60, height: 46 },
  overlay: { position: "absolute", width: 1, height: 1, opacity: 0 },
});
