import { create } from 'zustand';
import { PropertyModel } from '../types/property';
import apiClient from '../api/apiClient';

interface ListingState {
  listings: PropertyModel[];
  selectedProperty: PropertyModel | null;
  isLoading: boolean;
  error: string | null;
  
  fetchHomeListings: () => Promise<void>;
  fetchPropertyById: (id: string) => Promise<void>;
  addProperty: (formData: FormData) => Promise<void>;
  updateProperty: (id: string, formData: FormData) => Promise<void>;
}

export const useListingStore = create<ListingState>((set) => ({
  listings: [],
  selectedProperty: null,
  isLoading: false,
  error: null,

  fetchHomeListings: async () => {
    set({ isLoading: true });
    try {
      const [homesRes, carsRes] = await Promise.all([
        apiClient.get('/api/properties', { params: { assetType: 'HOME', limit: 50 } }),
        apiClient.get('/api/properties', { params: { assetType: 'CAR', limit: 50 } }),
      ]);
      set({ 
        listings: [...homesRes.data.properties, ...carsRes.data.properties],
        isLoading: false 
      });
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
    }
  },

  fetchPropertyById: async (id: string) => {
    set({ isLoading: true, error: null, selectedProperty: null });
    try {
      const response = await apiClient.get(`/api/properties/${id}`);
      set({
        selectedProperty: response.data?.property ?? response.data ?? null,
        isLoading: false,
      });
    } catch (err: any) {
      set({ error: err.message, isLoading: false, selectedProperty: null });
    }
  },

  addProperty: async (formData: FormData) => {
    set({ isLoading: true, error: null });
    try {
      await apiClient.post('/api/properties/create', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      set({ isLoading: false });
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
      throw err;
    }
  },
  updateProperty: async (id, formData) => {
    set({ isLoading: true, error: null });
    try {
      await apiClient.patch(`/api/properties/${id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      set({ isLoading: false });
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
      throw err;
    }
  },
}));
