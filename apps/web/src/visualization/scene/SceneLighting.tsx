export function SceneLighting({
  isDark = true,
  enableShadows = true,
}: {
  isDark?: boolean;
  enableShadows?: boolean;
}) {
  return (
    <>
      <ambientLight intensity={isDark ? 0.68 : 0.85} />
      <directionalLight
        position={[6, 10, 10]}
        intensity={1.15}
        castShadow={enableShadows}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={35}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />
      <directionalLight position={[-6, -4, 6]} intensity={0.32} color="#93C5FD" />
    </>
  );
}
