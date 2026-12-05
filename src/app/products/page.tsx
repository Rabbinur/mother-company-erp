"use client";

import React, { useState } from "react";
import { ProductHeader } from "@/components/products/ProductHeader";
import { ProductFilters } from "@/components/products/ProductFilters";
import { ProductTable, ProductItem } from "@/components/products/ProductTable";
import { ProductCreateModal } from "@/components/products/ProductCreateModal";
import { ProductEditModal } from "@/components/products/ProductEditModal";
import {
  useGetProductsQuery,
  useGetCategoriesQuery,
} from "@/redux/services/productApi";

export default function ProductsPage() {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);

  const {
    data: productsRes,
    isLoading,
    isFetching,
    refetch: refetchProducts,
  } = useGetProductsQuery({
    search: search || undefined,
    categoryId: selectedCategory || undefined,
  });

  const { data: categoriesRes } = useGetCategoriesQuery();

  const products = (productsRes?.success ? productsRes.data : []) || [];
  const categories = (categoriesRes?.success ? categoriesRes.data : []) || [];

  return (
    <div className="space-y-6">
      <ProductHeader onAddNew={() => setShowCreateModal(true)} />

      <ProductFilters
        search={search}
        onSearchChange={setSearch}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        categories={categories}
      />

      <ProductTable
        products={products}
        loading={isLoading || isFetching}
        onEdit={setEditingProduct}
      />

      <ProductCreateModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        categories={categories}
        onCreated={refetchProducts}
      />

      <ProductEditModal
        product={editingProduct}
        onClose={() => setEditingProduct(null)}
        categories={categories}
        onUpdated={refetchProducts}
      />
    </div>
  );
}
