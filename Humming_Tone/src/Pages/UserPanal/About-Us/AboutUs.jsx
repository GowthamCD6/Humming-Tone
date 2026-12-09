import React, { useEffect, useState } from 'react';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { SITE_ASSETS } from '../../../utils/siteAssets';
import UserFooter from '../../../components/User-Footer-Card/UserFooter';
import { Link } from 'react-router-dom';
import './AboutUs.css';
import SeoHead from '../../../seo/SeoHead';
import { webPageSchema, breadcrumbSchema, localBusinessSchema } from '../../../seo/core';
import { getCanonicalSiteUrl, parseStoreAddress, DEFAULT_STORE_INFO } from '../../../seo/seoConfig';
import { getSiteContent, fetchSiteContent } from '../../../utils/siteContentStore';

const aboutHeroImage = SITE_ASSETS.aboutHero;
const aboutHeroVideo = SITE_ASSETS.aboutVideo;
const aboutDetailImage = SITE_ASSETS.aboutDetail;
const craftsmanshipImage = SITE_ASSETS.craftsmanship;

const AboutUs = () => {
  const [siteData, setSiteData] = useState(() => getSiteContent());

  useEffect(() => {
    window.scrollTo(0, 0);
    fetchSiteContent().then((data) => {
      if (data) setSiteData(data);
    }).catch(() => {});
  }, []);

  const siteUrl = getCanonicalSiteUrl();
  const company = siteData?.footer?.company || {};

  return (
    <div className="luxury-about-page">
      <SeoHead
        page={{
          title: 'About Us',
          description:
            'Discover the story, tailoring craftsmanship, and design philosophy behind Humming Tone — Tirupur atelier for contemporary apparel.',
          path: '/usertab/about-us',
          ogImage: aboutHeroImage,
          jsonLd: [
            webPageSchema({
              type: 'AboutPage',
              name: 'About Us | Humming Tone',
              url: `${siteUrl}/usertab/about-us`,
              websiteUrl: siteUrl,
            }),
            localBusinessSchema({
              name: siteData?.footer?.brandName || DEFAULT_STORE_INFO.brandName,
              url: siteUrl,
              image: [aboutHeroImage, aboutDetailImage, craftsmanshipImage],
              email: company.email || DEFAULT_STORE_INFO.email,
              telephone: company.phone || DEFAULT_STORE_INFO.phone,
              address: parseStoreAddress(company.address),
            }),
            breadcrumbSchema([
              { name: 'Home', url: `${siteUrl}/usertab/home` },
              { name: 'About Us', url: `${siteUrl}/usertab/about-us` },
            ]),
          ],
        }}
      />

      {/* ── 1. Hero Banner with Background Video ── */}
      <section className="about-atelier-hero">
        <div className="about-hero-video-wrap">
          <video
            className="about-hero-bg-video"
            autoPlay
            muted
            loop
            playsInline
            poster={aboutHeroImage}
          >
            <source
              src={aboutHeroVideo}
              type="video/mp4"
            />
            {/* Fallback if video doesn't load */}
            <img src={aboutHeroImage} alt="Humming Tone Atelier Studio" />
          </video>
          <div className="about-hero-overlay"></div>
        </div>

        <div className="about-hero-caption">
          <span className="about-hero-subtag">ABOUT HUMMING TONE</span>
          <h1 className="about-hero-headline">A Legacy of Refinement</h1>
          <p className="about-hero-subtext">Discover the craftsmanship, passion, and vision behind Humming Tone</p>
          <div className="hero-buttons">
            <Link to="/usertab/all-products" className="hero-cta-button">EXPLORE COLLECTIONS</Link>
            <Link to="/usertab/customize" className="hero-secondary-button">CUSTOMIZE ATELIER</Link>
          </div>
        </div>

        <div className="hero-scroll-down" onClick={() => window.scrollTo({ top: window.innerHeight * 0.75, behavior: 'smooth' })}>
          <KeyboardArrowDownIcon className="bounce-icon" />
        </div>
      </section>

      {/* ── 2. About the Brand ── */}
      <section className="about-brand-section">
        <div className="about-brand-container">
          <div className="about-brand-text">
            <span className="about-section-kicker">THE BRAND</span>
            <h2 className="about-section-title">Born from Passion, Built with Purpose</h2>
            <p className="about-section-body">
              Humming Tone was founded with a singular vision — to create clothing that speaks louder 
              than words. We are not just a fashion label; we are a movement that celebrates individuality 
              through intentional design. From our roots as an independent atelier to becoming a trusted 
              name in contemporary streetwear and bespoke tailoring, our journey has always been 
              guided by authenticity and an unrelenting pursuit of quality.
            </p>
            <p className="about-section-body">
              Every collection we release tells a story, every piece carries the DNA of our 
              brand — bold, considered, and effortlessly modern.
            </p>
          </div>
          <div className="about-brand-visual">
            <div className="about-brand-image-frame">
              <img 
                src={aboutDetailImage} 
                alt="Precision tailoring detail" 
                className="about-brand-img"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. About Our Products ── */}
      <section className="about-product-section">
        <div className="about-product-container">
          <div className="about-product-visual">
            <div className="about-product-image-frame">
              <img 
                src={craftsmanshipImage} 
                alt="Humming Tone atelier craftsmanship" 
                className="about-product-img"
              />
            </div>
          </div>
          <div className="about-product-text">
            <span className="about-section-kicker">OUR PRODUCTS</span>
            <h2 className="about-section-title">Crafted to Last, Designed to Inspire</h2>
            <p className="about-section-body">
              Each Humming Tone garment undergoes a rigorous design process — from initial concept 
              sketches to fabric sourcing, pattern cutting, and final quality inspection. We work 
              exclusively with premium cotton, organic blends, and responsibly sourced materials 
              to deliver products that feel as extraordinary as they look.
            </p>
            <p className="about-section-body">
              Whether it's an oversized streetwear silhouette or a precision-tailored classic, 
              every product carries our commitment to comfort, durability, and style that transcends 
              seasons.
            </p>
            <div className="about-product-cta">
              <Link to="/usertab/all-products" className="about-cta-link">
                <span>EXPLORE COLLECTIONS</span>
                <span className="about-cta-arrow">→</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. Our Workers / Team ── */}
      <section className="about-team-section">
        <div className="about-team-container">
          <div className="about-team-header">
            <span className="about-section-kicker">OUR PEOPLE</span>
            <h2 className="about-section-title">The Hands Behind Every Stitch</h2>
            <p className="about-team-intro">
              Behind every Humming Tone garment is a dedicated team of designers, tailors, and 
              artisans who pour their skill and passion into every piece. Our workshop is a 
              collaborative space where creativity meets precision.
            </p>
          </div>

          <div className="about-team-values-grid">
            <div className="team-value-card">
              <span className="team-value-number">01</span>
              <h3 className="team-value-title">Expert Artisans</h3>
              <p className="team-value-desc">
                Our skilled tailors bring decades of combined experience in pattern cutting, 
                hand-finishing, and quality craftsmanship to every garment we produce.
              </p>
            </div>
            <div className="team-value-card">
              <span className="team-value-number">02</span>
              <h3 className="team-value-title">Design Innovation</h3>
              <p className="team-value-desc">
                Our design team stays ahead of global trends while staying true to our brand 
                identity — merging streetwear edge with refined elegance.
              </p>
            </div>
            <div className="team-value-card">
              <span className="team-value-number">03</span>
              <h3 className="team-value-title">Fair Workspace</h3>
              <p className="team-value-desc">
                We are committed to ethical working conditions, fair wages, and a supportive 
                environment where every team member can thrive and grow.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5. Our Customers ── */}
      <section className="about-customers-section">
        <div className="about-customers-container">
          <div className="about-customers-text">
            <span className="about-section-kicker">OUR COMMUNITY</span>
            <h2 className="about-section-title">You Are the Movement</h2>
            <p className="about-section-body">
              Our customers are not just buyers — they are the heartbeat of Humming Tone. From 
              college students expressing their identity to professionals who demand quiet luxury, 
              our community spans ages, styles, and stories. We listen, we evolve, and we design 
              with you in mind.
            </p>
            <p className="about-section-body">
              Every review, every photo you share, and every repeat order fuels our passion to 
              keep pushing boundaries. This brand exists because of you.
            </p>
          </div>

          <div className="about-customers-stats">
            <div className="customer-stat-item">
              <span className="about-stat-value">10K+</span>
              <span className="about-stat-label">Happy Customers</span>
            </div>
            <div className="customer-stat-item">
              <span className="about-stat-value">500+</span>
              <span className="about-stat-label">Unique Products</span>
            </div>
            <div className="customer-stat-item">
              <span className="about-stat-value">50+</span>
              <span className="about-stat-label">Cities Served</span>
            </div>
            <div className="customer-stat-item">
              <span className="about-stat-value">99%</span>
              <span className="about-stat-label">Satisfaction Rate</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. Infinite Loop Luxury Perks Marquee Slider ── */}
      <section className="luxury-ticker-section">
        <div className="luxury-ticker-track">
          {[...Array(2)].map((_, trackIdx) => (
            <div className="luxury-ticker-group" key={trackIdx}>
              <div className="ticker-item">
                <span className="ticker-icon">✦</span>
                <span className="ticker-title">COMPLIMENTARY EXPRESS DELIVERY</span>
                <span className="ticker-sub">ON ALL DOMESTIC ORDERS</span>
              </div>
              <span className="ticker-dot">•</span>

              <div className="ticker-item">
                <span className="ticker-icon">✦</span>
                <span className="ticker-title">ALL TAXES & DUTIES INCLUDED</span>
                <span className="ticker-sub">TRANSPARENT ATELIER PRICING</span>
              </div>
              <span className="ticker-dot">•</span>

              <div className="ticker-item">
                <span className="ticker-icon">✦</span>
                <span className="ticker-title">EXCLUSIVE PROMO CODES</span>
                <span className="ticker-sub">USE CODE "HUMMING10" FOR 10% OFF</span>
              </div>
              <span className="ticker-dot">•</span>

              <div className="ticker-item">
                <span className="ticker-icon">✦</span>
                <span className="ticker-title">100% BESPOKE CRAFTSMANSHIP</span>
                <span className="ticker-sub">PREMIUM ITALIAN WOOL & COTTON</span>
              </div>
              <span className="ticker-dot">•</span>

              <div className="ticker-item">
                <span className="ticker-icon">✦</span>
                <span className="ticker-title">EASY 7-DAY EXCHANGES</span>
                <span className="ticker-sub">SEAMLESS DOORSTEP PICKUP</span>
              </div>
              <span className="ticker-dot">•</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── 7. CTA Banner ── */}
      <section className="about-final-cta-section">
        <div className="about-final-cta-container">
          <h2 className="about-final-cta-title">Ready to Experience Humming Tone?</h2>
          <p className="about-final-cta-desc">
            Discover our latest collections and find your perfect style today.
          </p>
          <Link to="/usertab/all-products" className="about-final-cta-btn">
            SHOP NOW
          </Link>
        </div>
      </section>

      {/* Footer */}
      <UserFooter />
    </div>
  );
};

export default AboutUs;