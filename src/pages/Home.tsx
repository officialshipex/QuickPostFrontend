import React, { Suspense, lazy, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { HeroSection } from '../components/sections/HeroSection';
import { TrustedBrands } from '../components/sections/TrustedBrands';
import { AmbitionShowcase } from '../components/sections/AmbitionShowcase';
import { SwitchStory } from '../components/sections/SwitchStory';
import { Features } from '../components/sections/Features';
import { ProfitsSection } from '../components/sections/ProfitsSection';
import { HowItWorks } from '../components/sections/HowItWorks';
import { ServicesPortfolioSection } from '../components/sections/ServicesPortfolioSection';
import { ValueAddedServicesSection } from '../components/sections/ValueAddedServicesSection';
import { FinalCtaBand } from '../components/sections/FinalCtaBand';
import { StatsSection } from '../components/sections/StatsSection';
import { OfferPopup } from '../components/sections/OfferPopup';
import { TrackFab } from '../components/layout/TrackFab';

const ShippingNetworkScene = lazy(() => import('../components/sections/ShippingNetworkScene').then(m => ({ default: m.ShippingNetworkScene })));

export function Home() {
  const location = useLocation();
  const heroRef = useRef<HTMLDivElement>(null);
  const openSignup = location.hash === '#signup';

  useEffect(() => {
    if (openSignup) heroRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [openSignup]);

  // Arriving from another page via a section link (navbar "Platform"/"Pricing" → /#features): scroll to that section
  // once it is on the page. The browser does not do this itself for in-app navigation.
  const sectionHash = location.hash && location.hash !== '#signup' ? location.hash.slice(1) : '';
  useEffect(() => {
    if (!sectionHash) return;
    const t = window.setTimeout(() => {
      document.getElementById(decodeURIComponent(sectionHash))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
    return () => window.clearTimeout(t);
  }, [sectionHash, location.key]);

  return (
    <div className="min-h-screen flex flex-col bg-background font-sans text-secondary selection:bg-[#00A86B]/20 selection:text-[#00A86B]">
      {/* transparent bar with white text over the green hero */}
      <Navbar alwaysFloating={false} />
      <main className="flex-1">
        <div ref={heroRef}>
          <HeroSection openSignupOnMount={openSignup} />
        </div>
        {/* desktop only (the section hides itself below lg) */}
        <AmbitionShowcase />
        <TrustedBrands />
        {/* desktop only: brand film (renders nothing below lg, so the video never loads on phones) */}
        <SwitchStory />
        <Features />
        <Suspense fallback={<div aria-hidden className="bg-[#F4F6F5] py-[48px] md:py-[80px]"><div className="max-w-[1320px] mx-auto px-4 md:px-8"><div className="min-h-[420px] lg:min-h-[480px]" /></div></div>}>
          <ShippingNetworkScene />
        </Suspense>
        <ProfitsSection />
        <HowItWorks />
        <ValueAddedServicesSection />
        {/* Phones: after Value Added Services. Desktop: last thing before the footer (below). */}
        <div className="md:hidden"><FinalCtaBand /></div>
        <ServicesPortfolioSection />
        <StatsSection />
        <div className="hidden md:block"><FinalCtaBand /></div>
      </main>
      <Footer hideCta />
      <OfferPopup />
      <TrackFab afterRef={heroRef} />
    </div>
  );
}
