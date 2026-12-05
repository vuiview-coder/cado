import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Biểu tượng CADo: vật thể kỹ thuật, đường ghi kích thước cam, điểm bắt dính xanh. */
export default function Logo({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024" accessibilityLabel="Biểu tượng CADo">
      <Rect width={1024} height={1024} rx={230} fill="#1D232C" />
      <Path d="M300 430 H724 V724 H300 Z" fill="none" stroke="#F2F4F7" strokeWidth={30} strokeLinejoin="round" />
      <Circle cx={512} cy={577} r={62} fill="none" stroke="#F2F4F7" strokeWidth={26} />
      <Path d="M300 400 V250 M724 400 V250 M330 300 H694" stroke="#FF9F1C" strokeWidth={22} strokeLinecap="round" />
      <Path
        d="M300 300 L370 262 L370 338 Z M724 300 L654 262 L654 338 Z"
        fill="#FF9F1C"
        stroke="#FF9F1C"
        strokeWidth={10}
        strokeLinejoin="round"
      />
      <Circle cx={724} cy={724} r={46} fill="#3DDC97" />
      <Circle cx={724} cy={724} r={20} fill="#1D232C" />
    </Svg>
  );
}
