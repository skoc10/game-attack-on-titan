import * as THREE from 'three';

/** Taşıyıcı Dev'in sırt yükü: koşum, uzun namlulu tüfek ve odun fıçısı. Ölçüler birim boy (1 = devin boyu) cinsindendir. */
export interface HaulerGear {
  root: THREE.Group;
  gun: THREE.Group;
  /** Namlunun ucu: merminin çıktığı nokta. */
  muzzle: THREE.Object3D;
  barrel: THREE.Group;
  logs: THREE.Mesh[];
}

const GUN_Y = 0.66;

export function buildHaulerGear(maxLogs: number): HaulerGear {
  const mat = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true });
  const leather = mat(0x4a3424);
  const iron = mat(0x3c4046);
  const steel = mat(0x6a7078);
  const wood = mat(0x8a5a30);
  const bark = mat(0x5e4226);
  const cut = mat(0xd8b47a);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.scale.set(sx, sy, sz);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const root = new THREE.Group();
  // Koşum: gövdeyi saran iki kayış ve sırttaki taşıma levhası.
  part(root, box, leather, 0.32, 0.022, 0.215, 0, 0.72, 0);
  part(root, box, leather, 0.3, 0.022, 0.21, 0, 0.6, 0);
  part(root, box, leather, 0.2, 0.2, 0.02, 0, 0.66, -0.1);

  // Tüfek: sağ omzun arkasında, namlusu başın yanından ileri uzanır.
  const gun = new THREE.Group();
  gun.position.set(0.12, GUN_Y, -0.135);
  gun.rotation.x = 0.3;
  root.add(gun);
  part(gun, box, wood, 0.05, 0.17, 0.05, 0, -0.12, 0); // dipçik
  part(gun, box, iron, 0.058, 0.13, 0.062, 0, 0.02, 0); // gövde
  part(gun, cyl, steel, 0.03, 0.46, 0.03, 0, 0.31, 0); // namlu
  part(gun, cyl, iron, 0.046, 0.05, 0.046, 0, 0.555, 0); // namlu ağzı
  part(gun, cyl, iron, 0.028, 0.14, 0.028, 0, 0.07, -0.048); // dürbün
  part(gun, cyl, steel, 0.036, 0.02, 0.036, 0, 0.145, -0.048);
  part(gun, box, iron, 0.02, 0.03, 0.03, 0, 0.03, -0.03);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.59, 0);
  gun.add(muzzle);

  // Fıçı: belin üstünde, ağzı sırttan dışarı bakar; kütükler ağzından taşar.
  const barrel = new THREE.Group();
  barrel.position.set(-0.07, 0.6, -0.185);
  barrel.rotation.x = Math.PI / 2; // silindirin ekseni sırttan dışarı (−z)
  root.add(barrel);
  part(barrel, cyl, wood, 0.15, 0.15, 0.15, 0, 0, 0);
  part(barrel, cyl, bark, 0.128, 0.152, 0.128, 0, 0, 0); // içi koyu
  for (const y of [-0.05, 0.05]) part(barrel, cyl, iron, 0.158, 0.014, 0.158, 0, y, 0);
  const logs: THREE.Mesh[] = [];
  for (let i = 0; i < maxLogs; i++) {
    const a = (i / Math.max(1, maxLogs - 1)) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.042;
    const len = 0.17 + ((i * 7) % 5) * 0.012;
    const log = part(barrel, cyl, bark, 0.036, len, 0.036, Math.sin(a) * r, -len / 2 + 0.03, Math.cos(a) * r);
    part(log, cyl, cut, 0.86, 0.04, 0.86, 0, -0.5, 0); // kesik yüz
    log.visible = false;
    logs.push(log);
  }
  barrel.visible = false;
  return { root, gun, muzzle, barrel, logs };
}

/** Tüfeğin geri tepmesi: `k` 1'den 0'a söner. */
export function recoilGun(gear: HaulerGear, k: number) {
  gear.gun.position.y = GUN_Y - k * 0.035;
}
