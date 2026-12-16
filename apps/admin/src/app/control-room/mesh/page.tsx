'use client';

import { useMemo, useState } from 'react';
import { ControlRoomLayout } from '@/components/control-room/ControlRoomLayout';
import { Building3DViewer } from '@/components/building/Building3DViewer';

type MeshAsset = {
  id: string;
  name: string;
  kind: 'forklift' | 'person' | 'pallet' | 'beacon';
  zone: string;
  lastSeen: string;
  x: number;
  y: number;
};

const DEMO_ASSETS: MeshAsset[] = [
  { id: 'a1', name: 'Forklift 01', kind: 'forklift', zone: 'Cold Store', lastSeen: '2s ago', x: 22, y: 58 },
  { id: 'a2', name: 'Forklift 02', kind: 'forklift', zone: 'Receiving Bay', lastSeen: '4s ago', x: 68, y: 42 },
  { id: 'a3', name: 'Warehouse Supervisor', kind: 'person', zone: 'Offices', lastSeen: '1s ago', x: 18, y: 22 },
  { id: 'a4', name: 'Pallet Jack A', kind: 'pallet', zone: 'Parts Store', lastSeen: '6s ago', x: 48, y: 66 },
  { id: 'a5', name: 'Pallet Jack B', kind: 'pallet', zone: 'Ground Floor', lastSeen: '3s ago', x: 74, y: 70 },
  { id: 'a6', name: 'BLE Anchor 12', kind: 'beacon', zone: 'Mezzanine', lastSeen: 'online', x: 55, y: 28 },
];

const TOGGLES = ['Names', 'Beacons', 'Fixtures', 'Anchors', 'Gateways', '2D', '3D'] as const;

export default function InsightMeshPage() {
  const [tab, setTab] = useState<'assets' | 'zones'>('assets');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(DEMO_ASSETS[0]?.id ?? null);
  const [mode, setMode] = useState<'3D' | '2D'>('3D');
  const [toggles, setToggles] = useState<Record<string, boolean>>({
    Names: true,
    Beacons: true,
    Fixtures: false,
    Anchors: true,
    Gateways: false,
    '2D': false,
    '3D': true,
  });

  const assets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEMO_ASSETS.filter(
      (a) => !q || a.name.toLowerCase().includes(q) || a.zone.toLowerCase().includes(q),
    );
  }, [query]);

  const selectedAsset = DEMO_ASSETS.find((a) => a.id === selected) ?? null;

  function flipToggle(name: (typeof TOGGLES)[number]) {
    if (name === '2D') {
      setMode('2D');
      setToggles((t) => ({ ...t, '2D': true, '3D': false }));
      return;
    }
    if (name === '3D') {
      setMode('3D');
      setToggles((t) => ({ ...t, '3D': true, '2D': false }));
      return;
    }
    setToggles((t) => ({ ...t, [name]: !t[name] }));
  }

  return (
    <ControlRoomLayout title="InSight Mesh">
      <div className="insight-mesh">
        <div className="insight-mesh__stage">
          <div className="insight-mesh__site">
            <strong>Cape Town Distribution</strong>
            <span>L2 Plant Deck · L1 Mezzanine · LG Ground Floor</span>
          </div>

          <div className="insight-mesh__toggles">
            {TOGGLES.map((name) => (
              <button
                key={name}
                type="button"
                className={toggles[name] ? 'is-on' : ''}
                onClick={() => flipToggle(name)}
              >
                {name}
              </button>
            ))}
          </div>

          <div className={`insight-mesh__viewport insight-mesh__viewport--${mode.toLowerCase()}`}>
            {mode === '3D' ? (
              <Building3DViewer
                model={{ propertyType: 'WAREHOUSE', name: 'Cape Town Distribution' }}
                alarmStatus="ARMED"
                interactive
              />
            ) : (
              <div className="insight-mesh__floorplan" aria-label="2D floorplan demo">
                <span className="zone zone-offices">OFFICES</span>
                <span className="zone zone-parts">PARTS STORE</span>
                <span className="zone zone-recv">RECEIVING BAY</span>
                <span className="zone zone-cold">COLD STORE</span>
              </div>
            )}

            {(toggles.Names || toggles.Beacons || toggles.Anchors) &&
              DEMO_ASSETS.filter((a) => {
                if (a.kind === 'beacon' && !toggles.Beacons && !toggles.Anchors) return false;
                return true;
              }).map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  className={`insight-mesh__pin insight-mesh__pin--${asset.kind} ${
                    selected === asset.id ? 'is-selected' : ''
                  }`}
                  style={{ left: `${asset.x}%`, top: `${asset.y}%` }}
                  onClick={() => setSelected(asset.id)}
                >
                  {toggles.Names ? asset.name : '•'}
                </button>
              ))}
          </div>

          <div className="insight-mesh__status">
            <span>Assets {DEMO_ASSETS.length}</span>
            <span>Online {DEMO_ASSETS.length}</span>
            <span>Buildings 2</span>
            <span>Anchors 28</span>
            <span>Accuracy ±2.58 m</span>
          </div>
        </div>

        <aside className="insight-mesh__side">
          <div className="insight-mesh__tabs">
            <button type="button" className={tab === 'assets' ? 'is-on' : ''} onClick={() => setTab('assets')}>
              Assets
            </button>
            <button type="button" className={tab === 'zones' ? 'is-on' : ''} onClick={() => setTab('zones')}>
              Zones
            </button>
          </div>
          <div className="insight-mesh__side-head">
            <strong>Ground Floor</strong>
            <input
              type="search"
              placeholder="Search assets…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {tab === 'assets' ? (
            <ul className="insight-mesh__list">
              {assets.map((asset) => (
                <li key={asset.id}>
                  <button
                    type="button"
                    className={selected === asset.id ? 'is-active' : ''}
                    onClick={() => setSelected(asset.id)}
                  >
                    <span className={`insight-mesh__kind insight-mesh__kind--${asset.kind}`} aria-hidden />
                    <span>
                      <strong>{asset.name}</strong>
                      <small>
                        {asset.zone} · {asset.lastSeen}
                      </small>
                    </span>
                    <em>No Addr.</em>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="insight-mesh__list">
              {['Offices', 'Parts Store', 'Receiving Bay', 'Cold Store', 'Mezzanine'].map((zone) => (
                <li key={zone}>
                  <button type="button">
                    <span className="insight-mesh__kind insight-mesh__kind--beacon" aria-hidden />
                    <span>
                      <strong>{zone}</strong>
                      <small>Demo zone · indoor mesh</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {selectedAsset && (
            <div className="insight-mesh__detail">
              <strong>{selectedAsset.name}</strong>
              <p>
                {selectedAsset.zone} · last seen {selectedAsset.lastSeen}
              </p>
              <p className="text-muted">Demo indoor position · BLE/RFID anchors not live this pass</p>
            </div>
          )}
        </aside>
      </div>
    </ControlRoomLayout>
  );
}
