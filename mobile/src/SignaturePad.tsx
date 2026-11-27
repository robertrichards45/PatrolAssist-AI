import { useRef, useState } from "react";
import { PanResponder, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { usePalette } from "./theme";
import { Button } from "./ui";

/** Finger signature. Value is SVG path data (scaled to a 320x140 box). */
export function SignaturePad({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const c = usePalette();
  const [paths, setPaths] = useState<string[]>(value ? [value] : []);
  const cur = useRef("");
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => { const { locationX: x, locationY: y } = e.nativeEvent; cur.current = `M${x.toFixed(1)},${y.toFixed(1)}`; setPaths((p) => [...p, cur.current]); },
    onPanResponderMove: (e) => { const { locationX: x, locationY: y } = e.nativeEvent; cur.current += ` L${x.toFixed(1)},${y.toFixed(1)}`; setPaths((p) => [...p.slice(0, -1), cur.current]); },
    onPanResponderRelease: () => { setPaths((p) => { onChange(p.join(" ")); return p; }); },
  })).current;
  return (
    <View style={{ gap: 8 }}>
      <View {...pan.panHandlers} style={{ height: 140, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: "#fff" }}>
        <Svg width="100%" height="100%">{paths.map((d, i) => <Path key={i} d={d} stroke="#0B1426" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />)}</Svg>
      </View>
      <Button small kind="ghost" label="Clear signature" onPress={() => { setPaths([]); onChange(""); }} />
    </View>
  );
}

export const signatureSvg = (d: string) => d ? `<svg width="320" height="140" xmlns="http://www.w3.org/2000/svg" style="border:1px solid #ccc"><path d="${d}" stroke="#000" stroke-width="2.5" fill="none"/></svg>` : "<i>Not signed</i>";
