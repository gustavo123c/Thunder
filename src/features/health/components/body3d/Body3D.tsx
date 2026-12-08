/* eslint-disable react/no-unknown-property -- three.js JSX elements (React Three Fiber) */
import {
  Component,
  type ComponentRef,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, type GestureResponderEvent, Pressable, Text, View } from 'react-native';
import * as THREE from 'three';

import { painLevel } from '@/domain/health/body-regions';
import {
  normalizeAngle,
  shortestRotation,
  viewRotation,
  type ZoneRef,
  zoneName,
} from '@/domain/health/body-zones';
import type { BodySex } from '@/domain/types/profile';
import { installTextDecoder } from '@/lib/polyfills/text-decoder';
import { haptic } from '@/components/ui/PressableScale';
import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

import type { PainLog } from '../../api/pain.api';
import { PAIN_COLORS } from '../BodyMap';
import { Canvas, useFrame, useThree } from './fiber';
import { loadBodyModel } from './models';
import {
  dragDelta,
  isTap,
  pickNear,
  shouldYieldToScroll,
  TAP_MAX_MOVE_PX,
  touchPoint,
  zoneFromHits,
} from './pick';
import { type MeshPoints, zoneEdgeWeights } from './zone-blend';

// three's GLTFLoader decodes the .glb JSON chunk with TextDecoder.
installTextDecoder();

/** Radians turned per pixel dragged. */
const DRAG_SPEED = 0.012;
/** Camera distance at zoom 1 and the zoom range. */
const BASE_DISTANCE = 3.3;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 1.6;
/** Height (m) the camera looks at: whole body at zoom 1, clamped between feet and head. */
const DEFAULT_FOCUS = 0.87;
const MIN_FOCUS = 0.1;
const MAX_FOCUS = 1.65;
/** Model meters panned per pixel dragged at zoom 1. */
const PAN_SPEED = 0.004;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type CameraState = { zoom: number; focus: number };

type Picker = (x: number, y: number, width: number, height: number) => ZoneRef | null;

type Palette = { body: string };

/** One material look for the whole body, zones included: no seams between them. */
const BODY_MATERIAL = { roughness: 0.75, metalness: 0 } as const;
/**
 * How far a zone turns orange under the finger and once chosen, and how much brighter it gets
 * (a vertex color above 1 lights the zone up like the emissive glow did, but keeps the soft edge).
 */
const PRESSED = { mix: 0.6, glow: 1.35 };
const SELECTED = { mix: 0.45, glow: 1.25 };

/** Edge weights per loaded model (meshes in traversal order), computed once. */
const edgeWeightCache = new WeakMap<THREE.Group, Map<number, Float32Array>>();

/** World-space positions and triangles of a mesh, for the zone edge weights. */
function worldPoints(mesh: THREE.Mesh): MeshPoints {
  const attribute = mesh.geometry.getAttribute('position');
  const positions = new Float32Array(attribute.count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < attribute.count; i++) {
    point.fromBufferAttribute(attribute, i).applyMatrix4(mesh.matrixWorld);
    positions[i * 3] = point.x;
    positions[i * 3 + 1] = point.y;
    positions[i * 3 + 2] = point.z;
  }
  return { positions, index: mesh.geometry.index?.array ?? null };
}

/** Pain color for a zone; a "center" pain of a bilateral region paints both sides. */
function zoneColor(pains: readonly PainLog[], name: string): string | null {
  const pain = pains.find(
    (p) =>
      zoneName(p) === name ||
      (p.side === 'center' && name.startsWith(`zone_${p.region}_`) && !name.endsWith('_center')),
  );
  return pain ? PAIN_COLORS[painLevel(pain.intensity)] : null;
}

function Model({
  source,
  pains,
  selected,
  pressed,
  palette,
  rotation,
}: {
  source: THREE.Group;
  pains: readonly PainLog[];
  selected: ZoneRef | null;
  /** Zone under the finger right now: lit at once, before the tap is confirmed. */
  pressed: ZoneRef | null;
  palette: Palette;
  rotation: { current: number };
}) {
  const group = useRef<THREE.Group>(null);

  // Own copy with one material per zone, so recoloring doesn't touch the cached model. Every
  // mesh gets the same material settings, so a zone without pain is exactly the body.
  const scene = useMemo(() => {
    const copy = source.clone(true);
    copy.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    copy.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const source = node.material as THREE.Material;
      node.userData.zone = source.name.startsWith('zone_') ? source.name : undefined;
      node.material = new THREE.MeshStandardMaterial(BODY_MATERIAL);
      meshes.push(node);
    });
    // Zones fade into the body over a couple of centimeters instead of a stepped border.
    let blend = edgeWeightCache.get(source);
    if (!blend) {
      const points = meshes.map((mesh) => worldPoints(mesh));
      const zones = meshes.flatMap((mesh, i) => (mesh.userData.zone ? [i] : []));
      blend = zoneEdgeWeights(points, zones);
      edgeWeightCache.set(source, blend);
    }
    for (const [i, weights] of blend) {
      const mesh = meshes[i]!;
      mesh.userData.weights = weights;
      mesh.geometry = mesh.geometry.clone();
      mesh.geometry.setAttribute(
        'color',
        new THREE.BufferAttribute(new Float32Array(weights.length * 3), 3),
      );
      (mesh.material as THREE.MeshStandardMaterial).vertexColors = true;
    }
    const box = new THREE.Box3().setFromObject(copy);
    const center = box.getCenter(new THREE.Vector3());
    copy.position.set(-center.x, -box.min.y, -center.z); // feet on the floor, spin in place
    return copy;
  }, [source]);

  useEffect(() => {
    const selectedName = selected ? zoneName(selected) : null;
    const pressedName = pressed ? zoneName(pressed) : null;
    const body = new THREE.Color(palette.body);
    const brand = new THREE.Color(colors.brand);
    const paint = new THREE.Color();
    const mixed = new THREE.Color();
    scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const material = node.material as THREE.MeshStandardMaterial;
      const name = node.userData.zone as string | undefined;
      const weights = node.userData.weights as Float32Array | undefined;
      if (!name || !weights) {
        material.color.copy(body);
        return;
      }
      // Vertex colors carry the paint; the material stays white so they show as they are.
      material.color.set('#ffffff');
      const pain = zoneColor(pains, name);
      paint.set(pain ?? palette.body);
      const lit = name === pressedName ? PRESSED : name === selectedName ? SELECTED : null;
      if (lit) paint.lerp(brand, lit.mix).multiplyScalar(lit.glow);
      const attribute = node.geometry.getAttribute('color') as THREE.BufferAttribute;
      const colorsOut = attribute.array as Float32Array;
      for (let i = 0; i < weights.length; i++) {
        mixed.copy(body).lerp(paint, weights[i]!);
        colorsOut[i * 3] = mixed.r;
        colorsOut[i * 3 + 1] = mixed.g;
        colorsOut[i * 3 + 2] = mixed.b;
      }
      attribute.needsUpdate = true;
    });
  }, [scene, pains, selected, pressed, palette]);

  useFrame((_, delta) => {
    const node = group.current;
    if (!node) return;
    const diff = rotation.current - node.rotation.y;
    node.rotation.y += Math.abs(diff) < 1e-4 ? diff : diff * Math.min(1, delta * 12);
  });

  return (
    <group ref={group}>
      <primitive object={scene} />
    </group>
  );
}

/** Eases the camera toward the zoom and focus height set by the gestures. */
function CameraRig({ view }: { view: { current: CameraState } }) {
  const look = useRef(DEFAULT_FOCUS);
  useFrame(({ camera }, delta) => {
    const ease = Math.min(1, delta * 10);
    const { zoom, focus } = view.current;
    camera.position.z += (BASE_DISTANCE / zoom - camera.position.z) * ease;
    look.current += (focus - look.current) * ease;
    camera.position.y = look.current + 0.03;
    camera.lookAt(0, look.current, 0);
  });
  return null;
}

/** Exposes raycasting from screen coordinates to the touch handler outside the Canvas. */
function PickerBridge({ onReady }: { onReady: (picker: Picker | null) => void }) {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    camera.lookAt(0, DEFAULT_FOCUS, 0);
    const raycaster = new THREE.Raycaster();
    onReady((x, y, width, height) => {
      raycaster.setFromCamera(
        new THREE.Vector2((x / width) * 2 - 1, -(y / height) * 2 + 1),
        camera,
      );
      return zoneFromHits(raycaster.intersectObjects(scene.children, true));
    });
    return () => onReady(null);
  }, [camera, scene, onReady]);
  return null;
}

/** The view's rect relative to the root (New Architecture DOM API); null where unsupported. */
function boundingRect(node: ComponentRef<typeof View> | null): DOMRectReadOnly | null {
  try {
    return typeof node?.getBoundingClientRect === 'function' ? node.getBoundingClientRect() : null;
  } catch {
    return null;
  }
}

/** Any failure (no WebGL, model not loaded) hands the screen back to the 2D map. */
class FailSafe extends Component<{ onError: (error: unknown) => void; children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

type Body3DProps = {
  sex: BodySex | null;
  pains: readonly PainLog[];
  selected: ZoneRef | null;
  onSelect: (zone: ZoneRef) => void;
  /** The 3D view can't run here: show the 2D map instead. */
  onUnavailable: (error: unknown) => void;
  height?: number;
};

/**
 * Realistic 3D body (MakeHuman, CC0) split into runner pain zones. Drag sideways to turn
 * it around the vertical axis, pinch (or +/−) to zoom, drag vertically while zoomed to
 * move along the body; tap a zone to report pain there.
 */
export function Body3D({
  sex,
  pains,
  selected,
  onSelect,
  onUnavailable,
  height = 420,
}: Body3DProps) {
  const theme = useThemeColors();
  const model: BodySex = sex ?? 'male';
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [size, setSize] = useState({ width: 0, height });
  const [loaded, setLoaded] = useState<{ sex: BodySex; scene: THREE.Group } | null>(null);
  const rotation = useRef(0);
  const view = useRef<CameraState>({ zoom: MIN_ZOOM, focus: DEFAULT_FOCUS });
  const [zoomed, setZoomed] = useState(false);
  const [pressed, setPressed] = useState<ZoneRef | null>(null);

  useEffect(() => {
    let active = true;
    loadBodyModel(model).then(
      (scene) => {
        if (active) setLoaded({ sex: model, scene });
      },
      (error: unknown) => {
        if (active) onUnavailable(error);
      },
    );
    return () => {
      active = false;
    };
  }, [model, onUnavailable]);
  const source = loaded?.sex === model ? loaded.scene : null;
  const picker = useRef<Picker | null>(null);
  const area = useRef<ComponentRef<typeof View>>(null);
  const gesture = useRef({
    start: 0,
    focus: DEFAULT_FOCUS,
    x: 0,
    y: 0,
    pageX: 0,
    pageY: 0,
    pinchDistance: 0,
    pinchZoom: MIN_ZOOM,
    pinched: false,
    zone: null as ZoneRef | null,
  });

  const palette = useMemo<Palette>(
    () => (theme.isDark ? { body: '#4A4D55' } : { body: '#D3D7DD' }),
    [theme.isDark],
  );

  const [setPicker] = useState(() => (next: Picker | null) => {
    picker.current = next;
  });

  /** Zone at a point of the body view, with a finger-sized tolerance (44 px). */
  function zoneAt(x: number, y: number): ZoneRef | null {
    const pick = picker.current;
    if (!pick || size.width <= 0) return null;
    return pickNear((px, py) => pick(px, py, size.width, size.height), x, y);
  }

  // Touch handling with the plain responder props (refs are only touched in handlers).
  const touch = {
    // Claim touches before the GL view; give clearly vertical drags back to the scroll view.
    onStartShouldSetResponderCapture: () => true,
    onResponderTerminationRequest: (event: GestureResponderEvent) => {
      // Zoomed in, vertical drags move along the body instead of scrolling the page.
      if (view.current.zoom > MIN_ZOOM || gesture.current.pinched) return false;
      return shouldYieldToScroll(
        event.nativeEvent.pageX - gesture.current.pageX,
        event.nativeEvent.pageY - gesture.current.pageY,
      );
    },
    onResponderGrant: (event: GestureResponderEvent) => {
      const e = event.nativeEvent;
      const point = touchPoint(
        { x: e.pageX, y: e.pageY },
        { x: e.locationX, y: e.locationY },
        boundingRect(area.current),
      );
      // Light the zone under the finger right away, before knowing if it is a tap.
      const zone = zoneAt(point.x, point.y);
      gesture.current = {
        start: rotation.current,
        focus: view.current.focus,
        x: point.x,
        y: point.y,
        pageX: e.pageX,
        pageY: e.pageY,
        pinchDistance: 0,
        pinchZoom: view.current.zoom,
        pinched: false,
        zone,
      };
      setPressed(zone);
    },
    onResponderMove: (event: GestureResponderEvent) => {
      const e = event.nativeEvent;
      const g = gesture.current;
      const [a, b] = e.touches;
      if (a && b) {
        if (g.zone) {
          g.zone = null;
          setPressed(null);
        }
        const distance = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
        if (!g.pinched || g.pinchDistance === 0) {
          g.pinched = true;
          g.pinchDistance = distance;
          g.pinchZoom = view.current.zoom;
          return;
        }
        view.current.zoom = clamp((g.pinchZoom * distance) / g.pinchDistance, MIN_ZOOM, MAX_ZOOM);
        return;
      }
      if (g.pinched) return; // lifting one finger after a pinch shouldn't spin the body
      // It became a drag: drop the touch highlight.
      if (g.zone && Math.hypot(e.pageX - g.pageX, e.pageY - g.pageY) >= TAP_MAX_MOVE_PX) {
        g.zone = null;
        setPressed(null);
      }
      rotation.current = g.start + dragDelta(e.pageX - g.pageX, DRAG_SPEED);
      if (view.current.zoom > MIN_ZOOM) {
        view.current.focus = clamp(
          g.focus + dragDelta(e.pageY - g.pageY, PAN_SPEED / view.current.zoom),
          MIN_FOCUS,
          MAX_FOCUS,
        );
      }
    },
    onResponderRelease: (event: GestureResponderEvent) => {
      const e = event.nativeEvent;
      const g = gesture.current;
      setPressed(null);
      if (g.pinched) {
        if (view.current.zoom <= MIN_ZOOM + 0.05) resetView();
        else setZoomed(true);
        return;
      }
      if (isTap(e.pageX - g.pageX, e.pageY - g.pageY)) {
        // The model may have finished loading during the touch: pick again if needed.
        const zone = g.zone ?? zoneAt(g.x, g.y);
        if (zone) {
          haptic('selection');
          onSelect(zone);
        }
        return;
      }
      setFacing(Math.abs(normalizeAngle(rotation.current)) < Math.PI / 2 ? 'front' : 'back');
    },
    // The scroll view (or the system) took the touch: no tap, no highlight left behind.
    onResponderTerminate: () => {
      gesture.current.zone = null;
      setPressed(null);
    },
  };

  function flip() {
    const next = facing === 'front' ? 'back' : 'front';
    rotation.current = shortestRotation(rotation.current, viewRotation(next));
    setFacing(next);
  }

  function zoomBy(factor: number) {
    const zoom = clamp(view.current.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (zoom <= MIN_ZOOM) {
      resetView();
      return;
    }
    view.current.zoom = zoom;
    setZoomed(true);
  }

  function resetView() {
    view.current = { zoom: MIN_ZOOM, focus: DEFAULT_FOCUS };
    setZoomed(false);
  }

  return (
    <View className="items-center pb-2">
      <View
        ref={area}
        testID="body-3d"
        accessible
        accessibilityLabel={`Corpo 3D ${model === 'male' ? 'masculino' : 'feminino'}. Use a lista de regiões para marcar dores com o leitor de tela.`}
        style={{ width: '100%', height }}
        onLayout={(e) => setSize(e.nativeEvent.layout)}
        {...touch}
      >
        <FailSafe onError={onUnavailable}>
          {/* pointerEvents="none": R3F's own touch overlay would otherwise ask for every
              move and compete with the handlers above; picking is done here by raycast. */}
          <Canvas
            camera={{ position: [0, 0.9, 3.3], fov: 30, near: 0.1, far: 20 }}
            pointerEvents="none"
          >
            <hemisphereLight args={['#ffffff', '#3a3f4a', 1.1]} />
            <directionalLight position={[1.5, 2.5, 3]} intensity={1.6} />
            <directionalLight position={[-2, 1.5, -2.5]} intensity={0.6} />
            {source ? (
              <Model
                source={source}
                pains={pains}
                selected={selected}
                pressed={pressed}
                palette={palette}
                rotation={rotation}
              />
            ) : null}
            <CameraRig view={view} />
            <PickerBridge onReady={setPicker} />
          </Canvas>
        </FailSafe>
        {source ? null : (
          <View
            pointerEvents="none"
            className="absolute inset-0 items-center justify-center"
            accessibilityLabel="Carregando o corpo 3D"
          >
            <ActivityIndicator color={theme.ink[300]} />
          </View>
        )}
      </View>
      {/* Siblings of the touch area, so their taps don't reach the body's responder. */}
      <View className="absolute right-0 top-2 gap-2">
        <ViewButton
          icon="add"
          label="Aproximar"
          onPress={() => zoomBy(ZOOM_STEP)}
          testID="body-zoom-in"
        />
        <ViewButton
          icon="remove"
          label="Afastar"
          onPress={() => zoomBy(1 / ZOOM_STEP)}
          testID="body-zoom-out"
        />
        {zoomed ? (
          <ViewButton icon="scan-outline" label="Ver o corpo inteiro" onPress={resetView} />
        ) : null}
      </View>
      <View className="absolute left-0 top-2">
        <ViewButton
          icon="sync-outline"
          label={facing === 'front' ? 'Ver costas' : 'Ver frente'}
          onPress={flip}
          testID="body-flip"
        />
      </View>
      <Text className="mt-1 px-4 text-center text-xs text-ink-400">
        {zoomed
          ? 'Arraste para cima ou para baixo para percorrer o corpo.'
          : 'Toque para marcar dor · pinça para aproximar.'}
      </Text>
    </View>
  );
}

function ViewButton({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      testID={testID}
      className="h-11 w-11 items-center justify-center rounded-full bg-ink-700 active:opacity-70"
    >
      <Ionicons name={icon} size={17} color={theme.ink[200]} />
    </Pressable>
  );
}
