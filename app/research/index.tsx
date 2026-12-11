import { Redirect, Stack } from "expo-router";

// The Research tab is now Season. Old /research links, including the retired
// trading redirects that land here first, continue into that hub.
export default function ResearchIndex() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Redirect href="/(tabs)/season" />
    </>
  );
}
