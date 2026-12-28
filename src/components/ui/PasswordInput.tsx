import { useState } from "react";
import { TextInput, Pressable, View, type TextInputProps } from "react-native";
import Feather from "@expo/vector-icons/Feather";

export function PasswordInput({
  style,
  secureTextEntry = true,
  ...props
}: TextInputProps) {
  const [visible, setVisible] = useState(false);
  if (!secureTextEntry) return <TextInput {...props} style={style} />;
  return (
    <View style={{ justifyContent: "center" }}>
      <TextInput
        {...props}
        autoCapitalize="none"
        autoCorrect={false}
        style={[style, { paddingRight: 48 }]}
        secureTextEntry={!visible}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? "Hide password" : "Show password"}
        onPress={() => setVisible(!visible)}
        style={{
          position: "absolute",
          right: 0,
          width: 46,
          height: 46,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Feather name={visible ? "eye-off" : "eye"} size={20} color="#586174" />
      </Pressable>
    </View>
  );
}
