import { useContext } from "react";
import { Accent } from "../../theme/styles";
import { Pressable, Text } from "react-native";
import { s } from "../../theme/styles";
export function Action({
  title,
  onPress,
  disabled = false,
  secondary = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  const color = useContext(Accent);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: color },
        secondary && s.secondaryButton,
        { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[s.label, secondary && { color }]}>{title}</Text>
    </Pressable>
  );
}
