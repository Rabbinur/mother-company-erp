"use client";

import React, { useState, useMemo } from "react";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/shared";
import {
  CategoryTaxonomyTables,
  CategoryItem,
  BrandItem,
} from "@/components/categories/CategoryTaxonomyTables";
import { CategoryModals } from "@/components/categories/CategoryModals";
import { useGetCategoriesQuery, useGetBrandsQuery } from "@/redux/services/productApi";

export default function CategoriesPage() {
  const [showCatModal, setShowCatModal] = useState(false);
  const [showBrandModal, setShowBrandModal] = useState(false);

  const { data: catRes, isLoading: catLoading, refetch: refetchCats } = useGetCategoriesQuery();
  const { data: brandRes, isLoading: brandLoading, refetch: refetchBrands } = useGetBrandsQuery();

  const categories = useMemo(
    () => (catRes?.success && Array.isArray(catRes.data) ? (catRes.data as CategoryItem[]) : []),
    [catRes]
  );
  const brands = useMemo(
    () => (brandRes?.success && Array.isArray(brandRes.data) ? (brandRes.data as BrandItem[]) : []),
    [brandRes]
  );
  const loading = catLoading || brandLoading;
  const fetchData = () => {
    void refetchCats();
    void refetchBrands();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Categories & Brands"
        description="Configure product taxonomy and brand classifications"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCatModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-600 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Add Category</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBrandModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Add Brand</span>
            </button>
          </div>
        }
      />

      <CategoryTaxonomyTables
        categories={categories}
        brands={brands}
        loading={loading}
      />

      <CategoryModals
        showCatModal={showCatModal}
        onCloseCatModal={() => setShowCatModal(false)}
        onCategoryCreated={fetchData}
        showBrandModal={showBrandModal}
        onCloseBrandModal={() => setShowBrandModal(false)}
        onBrandCreated={fetchData}
      />
    </div>
  );
}
