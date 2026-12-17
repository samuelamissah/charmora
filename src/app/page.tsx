import { Hero } from "@/components/landing/hero";
import { Features } from "@/components/landing/features";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Privacy } from "@/components/landing/privacy";
import { Faq } from "@/components/landing/faq";
import { CallToAction, SiteFooter } from "@/components/landing/footer";
import { SiteHeader } from "@/components/landing/site-header";

export default function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <SiteHeader />
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <Privacy />
        <Faq />
        <CallToAction />
      </main>
      <SiteFooter />
    </div>
  );
}
