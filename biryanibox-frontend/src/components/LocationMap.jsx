import React, { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';

/**
 * Read-only Leaflet map that pins a single coordinate — used by the cart's
 * "Current Location" delivery address picker. Leaflet itself (window.L) is
 * loaded once from index.html, so nothing is injected here.
 */
export default function LocationMap({ lat, lng, height = 180, label = 'Your current location' }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !containerRef.current) return undefined;
    if (!window.L) { setFailed(true); return undefined; }

    const L = window.L;
    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: false,
        dragging: false,
        touchZoom: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(mapRef.current);
    }

    const map = mapRef.current;
    map.setView([lat, lng], 16);

    const pinIcon = L.divIcon({
      html: '<div style="background:#f59e0b;border:3px solid #fff;border-radius:50%;width:22px;height:22px;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 12px rgba(0,0,0,0.45)"><span style="width:8px;height:8px;background:#fff;border-radius:50%"></span></div>',
      className: '',
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });
    if (markerRef.current) markerRef.current.setLatLng([lat, lng]);
    else markerRef.current = L.marker([lat, lng], { icon: pinIcon, interactive: false }).addTo(map);

    // The panel may have just mounted or resized — recompute tile coverage.
    const raf = requestAnimationFrame(() => { if (mapRef.current) mapRef.current.invalidateSize(); });
    return () => cancelAnimationFrame(raf);
  }, [lat, lng]);

  useEffect(() => () => {
    if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    markerRef.current = null;
  }, []);

  if (failed) {
    return (
      <div className="flex items-center justify-center gap-2 bg-white/5 text-text-muted text-[11px] font-bold" style={{ height }}>
        <MapPin size={13} className="text-primary" /> Map preview unavailable
      </div>
    );
  }

  return (
    <div className="relative w-full bg-black/30" style={{ height }} aria-label={label} role="img">
      <div ref={containerRef} className="absolute inset-0" />
    </div>
  );
}
