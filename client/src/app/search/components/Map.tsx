'use client';

import { useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useGlobalStore } from "@/store/useGlobalStore";
import { usePropertyStore } from "@/store/usePropertyStore";
import { formatLocation, getListingMainImage } from "@/lib/utils";
import { useTranslation } from "@/contexts/LanguageContext";

// Fix for Mapbox token
const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
if (token) {
    mapboxgl.accessToken = token;
}

const Map = () => {
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<mapboxgl.Map | null>(null);
    const { filters, searchType } = useGlobalStore();
    const { t } = useTranslation();

    const { properties, isLoading, error } = usePropertyStore();

    const items = properties;

    useEffect(() => {
        if (isLoading || error || !mapContainerRef.current) return;
        if (!token) return;

        if (!mapRef.current) {
            const map = new mapboxgl.Map({
                container: mapContainerRef.current,
                style: "mapbox://styles/mapbox/satellite-streets-v12",
                center: (filters.coordinates && filters.coordinates[0]) ? [filters.coordinates[0]!, filters.coordinates[1]!] : [38.7578, 8.9806],
                zoom: 12,
            });
            mapRef.current = map;
            map.addControl(new mapboxgl.NavigationControl(), 'bottom-right');
        } else {
            if (filters.coordinates && filters.coordinates[0] !== null) {
                mapRef.current.flyTo({
                    center: [filters.coordinates[0]!, filters.coordinates[1]!],
                    zoom: 12
                });
            }
        }

        const currentMarkers = document.getElementsByClassName('mapboxgl-marker');
        while (currentMarkers[0]) {
            currentMarkers[0].parentNode?.removeChild(currentMarkers[0]);
        }

        if (items && items.length > 0) {
            const bounds = new mapboxgl.LngLatBounds();
            let hasValidCoords = false;

            items.forEach((item: any) => {
                if (!item) return;

                // Use real coordinates from location object
                const lat = item.location?.lat;
                const lng = item.location?.lng;

                if (lat !== undefined && lng !== undefined && lat !== null && lng !== null) {
                    createMarker(item, mapRef.current!, [lng, lat], searchType, t);
                    bounds.extend([lng, lat]);
                    hasValidCoords = true;
                } else {
                    // Fallback to random placement near center if no coordinates
                    const center = mapRef.current?.getCenter() || { lng: 38.7578, lat: 8.9806 };
                    const fallbackLng = center.lng + (Math.random() - 0.5) * 0.01;
                    const fallbackLat = center.lat + (Math.random() - 0.5) * 0.01;
                    createMarker(item, mapRef.current!, [fallbackLng, fallbackLat], searchType, t);
                }
            });

            // Automatically fit the map to show all markers
            if (hasValidCoords && mapRef.current) {
                mapRef.current.fitBounds(bounds, {
                    padding: { top: 50, bottom: 50, left: 50, right: 50 },
                    maxZoom: 14,
                    duration: 1500
                });
            }
        }
    }, [isLoading, error, items, filters, searchType]);

    useEffect(() => {
        const resizeMap = () => mapRef.current?.resize();
        window.addEventListener('resize', resizeMap);
        return () => window.removeEventListener('resize', resizeMap);
    }, []);

    return (
        <div className="flex-1 lg:flex-[2] relative rounded-xl overflow-hidden shadow-sm border border-border mx-1 h-full">
            <div className="map-container h-full w-full" ref={mapContainerRef} />
        </div>
    );
};

const createMarker = (item: any, map: mapboxgl.Map, lngLat: [number, number], type: string, t: any) => {
    const el = document.createElement('div');
    const imageUrl = getListingMainImage(item);
    const locationStr = formatLocation(item.location);

    el.className = 'marker';
    el.style.backgroundImage = `url(${imageUrl})`;
    el.style.width = '42px';
    el.style.height = '42px';
    el.style.backgroundSize = 'cover';
    el.style.borderRadius = '50%';
    el.style.border = '2px solid white';
    el.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
    el.style.cursor = 'pointer';

    const priceTag = document.createElement('div');
    priceTag.innerText = `${t('common.etb')} ${(item.price / 1000).toFixed(0)}k`;
    priceTag.className = "bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5 rounded-full shadow-md absolute -bottom-1 left-1/2 transform -translate-x-1/2 whitespace-nowrap z-10 border border-white/20";

    const container = document.createElement('div');
    container.className = "relative group hover:scale-110 transition-transform duration-200 z-0 hover:z-50";
    container.appendChild(el);
    container.appendChild(priceTag);

    return new mapboxgl.Marker(container)
        .setLngLat(lngLat)
        .setPopup(
            new mapboxgl.Popup({ offset: 25, closeButton: false }).setHTML(
                `
        <a href="/${type === 'property' ? 'property' : 'vehicle'}/${item.id}" class="block group/popup cursor-pointer no-underline">
          <div class="p-0 w-48 overflow-hidden rounded-xl bg-card border border-border shadow-xl hover:border-primary transition-all duration-300">
            <div class="h-24 w-full bg-cover bg-center transition-transform duration-500 group-hover/popup:scale-110" style="background-image: url('${imageUrl}')"></div>
            <div class="p-3">
              <h3 class="font-bold text-sm truncate text-foreground group-hover/popup:text-primary transition-colors">${item.title}</h3>
              <p class="text-[10px] text-muted-foreground mb-1 font-medium uppercase truncate">${locationStr}</p>
              <p class="font-bold text-primary text-base">${t('common.etb')} ${item.price.toLocaleString()}<span class="text-[10px] font-normal text-muted-foreground ml-1">${type === 'property' ? t('common.perMo') : ''}</span></p>
            </div>
          </div>
        </a>
        `
            )
        )
        .addTo(map);
};

export default Map;
