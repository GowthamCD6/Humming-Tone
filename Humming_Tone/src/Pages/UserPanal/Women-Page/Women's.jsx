import React, { useState, useEffect } from 'react';
import UserFooter from '../../../components/User-Footer-Card/UserFooter';
import ProductGridSkeleton from '../../../components/ProductSkeleton/ProductSkeleton';
import ProductCard from '../../../components/ProductCard/ProductCard';
import './Women.css';
import axios from 'axios';
import { Link, useSearchParams } from 'react-router-dom';
import { API_BASE_URL, getImageUrl } from '../../../utils/apiConfig';
import SeoHead from '../../../seo/SeoHead';
import { webPageSchema, breadcrumbSchema } from '../../../seo/core';
import { getCanonicalSiteUrl } from '../../../seo/seoConfig';

const Women = ({ onViewDetails: _onViewDetails = () => {} }) => {
  const [searchParams] = useSearchParams();
  const selectedCategory = searchParams.get('category') || '';
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch products from the API for Women's category
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        let url = `${API_BASE_URL}/user/fetch_products?gender=women`;
        if (selectedCategory) {
          url += `&category=${encodeURIComponent(selectedCategory)}`;
        }
        const response = await axios.get(url);

        const fetchedProducts = response.data.map(product => ({
          ...product,
          price: parseFloat(product.price),
          image: getImageUrl(product.image_path)
        }));

        setProducts(fetchedProducts);
      } catch (error) {
        console.error('Error fetching products:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, [selectedCategory]);

  const siteUrl = getCanonicalSiteUrl();
  const headingText = selectedCategory ? `Women's ${selectedCategory}` : "Women's Collection";

  return (
    <div className="women-collection-page">
      <SeoHead
        page={{
          title: headingText,
          description: `Discover Humming Tone ${headingText} crafted for effortless style, tailored comfort, and modern fashion.`,
          path: '/usertab/women',
          canonical: `${siteUrl}/usertab/women`,
          jsonLd: [
            webPageSchema({
              type: 'CollectionPage',
              name: `${headingText} | Humming Tone`,
              url: `${siteUrl}/usertab/women`,
              websiteUrl: siteUrl,
            }),
            breadcrumbSchema([
              { name: 'Home', url: `${siteUrl}/usertab/home` },
              { name: "Women's Collection", url: `${siteUrl}/usertab/women` },
            ]),
          ],
        }}
      />
      {/* Products Section - Conditional Rendering */}
      {loading ? (
        <div className="women-products-section">
          <div className="women-section-intro">
            <h1 className="women-section-heading">
              {headingText}
            </h1>
            <div className="women-heading-accent"></div>
          </div>
          <ProductGridSkeleton count={8} />
        </div>
      ) : products.length > 0 ? (
        <div className="women-products-section">
          <div className="women-section-intro">
            <h1 className="women-section-heading">
              {headingText}
            </h1>
            <div className="women-heading-accent"></div>
          </div>

          <div className="luxury-editorial-grid women-product-grid">
            {products.map(product => (
              <ProductCard key={product.id} product={product} fallbackCategory="WOMEN'S COUTURE" />
            ))}
          </div>
        </div>
      ) : (
        <div className="women-no-products-container">
          <h2 className="women-no-products-title">No Products Found</h2>
          <p className="women-no-products-text">
            {selectedCategory ? (
              <>No products found in <strong>"{selectedCategory}"</strong>.<br />Try viewing the entire collection.</>
            ) : (
              <>Try adjusting your filters or browse our complete<br />collection.</>
            )}
          </p>
          <Link className="women-view-all-button" to="/usertab/women">VIEW ALL WOMEN'S PRODUCTS</Link>
        </div>
      )}

      <UserFooter />
    </div>
  );
};

export default Women;