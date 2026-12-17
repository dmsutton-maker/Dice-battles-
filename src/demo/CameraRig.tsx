import { useThree } from '@react-three/fiber/native';
import { useEffect } from 'react';
import * as THREE from 'three';
import { fitCamera, menuCamera } from './cameraFit';

/**
 * Keeps the camera framed to the arena for the current viewport size.
 * Re-fits on mount and on any canvas resize (rotation, split view, etc.).
 *
 * `menu`: the board is the picture behind the home screen, so the same
 * framing is slid down the screen, clear of the game's name (menuCamera).
 */
export function CameraRig({ menu = false }: { menu?: boolean }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (size.width > 0 && size.height > 0) {
      const fit = menu ? menuCamera : fitCamera;
      fit(camera as THREE.PerspectiveCamera, size.width / size.height);
      // The board may be drawing only on demand.
      invalidate();
    }
  }, [camera, size.width, size.height, menu, invalidate]);

  return null;
}
