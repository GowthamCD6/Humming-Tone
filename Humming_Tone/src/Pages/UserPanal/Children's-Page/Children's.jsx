import React, { useState, useEffect } from 'react';
import UserFooter from '../../../components/User-Footer-Card/UserFooter';
import ProductGridSkeleton from '../../../components/ProductSkeleton/ProductSkeleton';
import ProductCard from '../../../components/ProductCard/ProductCard';
import './Children\'s.css';
import axios from 'axios';
import { Link, useSearchParams } from 'react-router-dom';
import { API_BASE_URL, getImageUrl } from '../../../utils/apiConfig';
import SeoHead from '../../../seo/SeoHead';
import { webPageSchema, breadcrumbSchema } from '../../../seo/core';
import { getCanonicalSiteUrl } from '../../../seo/seoConfig';

const Children = ({ onViewDetails: _onViewDetails = () => {} }) => {
  const [searchParams] = useSearchParams();
  const selectedCategory = searchParams.get('category') || '';
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch products from the API for Children's category
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        let url = `${API_BASE_URL}/user/fetch_products?gender=children`;
        if (selectedCategory) {
          url += `&category=${encodeURIComponent(selectedCategory)}`;
        }
        const response = await axios.get(url);
        const fetchedProducts = response.data.map(product => ({
          ...product,
          price: parseFloat(product.price),
          image: getImageUrl(product.image_path),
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
  const headingText = selectedCategory ? `Children's ${selectedCategory}` : "Children's Collection";

  return (
    <div className="childrens-collection-page">
      <SeoHead
        page={{
          title: headingText,
          description: `Shop Humming Tone ${headingText} featuring durable, breathable everyday apparel designed for children.`,
          path: '/usertab/children',
          canonical: `${siteUrl}/usertab/children`,
          jsonLd: [
            webPageSchema({
              type: 'CollectionPage',
              name: `${headingText} | Humming Tone`,
              url: `${siteUrl}/usertab/children`,
              websiteUrl: siteUrl,
            }),
            breadcrumbSchema([
              { name: 'Home', url: `${siteUrl}/usertab/home` },
              { name: "Children's Collection", url: `${siteUrl}/usertab/children` },
            ]),
          ],
        }}
      />
      {/* Products Section - Conditional Rendering */}
      {loading ? (
        <div className="childrens-products-section">
          <div className="childrens-section-intro">
            <h1 className="childrens-section-heading">
              {headingText}
            </h1>
            <div className="childrens-heading-accent"></div>
          </div>
          <ProductGridSkeleton count={8} />
        </div>
      ) : products.length > 0 ? (
        <div className="childrens-products-section">
          <div className="childrens-section-intro">
            <h1 className="childrens-section-heading">
              {headingText}
            </h1>
            <div className="childrens-heading-accent"></div>
          </div>
          
          <div className="luxury-editorial-grid childrens-product-grid">
            {products.map(product => (
              <ProductCard key={product.id} product={product} fallbackCategory="CHILDREN'S SUITE" />
            ))}
          </div>
        </div>
      ) : (
        <div className="childrens-no-products-container">
          <h2 className="childrens-no-products-title">No Products Found</h2>
          <p className="childrens-no-products-text">
            {selectedCategory ? (
              <>No products found in <strong>"{selectedCategory}"</strong>.<br />Try viewing the entire collection.</>
            ) : (
              <>Try adjusting your filters or browse our complete<br />collection.</>
            )}
          </p>
          <Link className="childrens-view-all-button" to="/usertab/children">VIEW ALL CHILDREN'S PRODUCTS</Link>
        </div>
      )}
      
      {/* Footer */}
      <UserFooter />
    </div>
  );
};

export default Children;
