import { Navbar } from "@frontend/components/marketing/navbar";
import { Hero } from "@frontend/components/marketing/hero";
import { ProblemSolution } from "@frontend/components/marketing/problem-solution";
import { Features } from "@frontend/components/marketing/features";
import { HowItWorks } from "@frontend/components/marketing/how-it-works";
import { Platform } from "@frontend/components/marketing/platform";
import { Benefits } from "@frontend/components/marketing/benefits";
import { FinalCta } from "@frontend/components/marketing/final-cta";
import { Footer } from "@frontend/components/marketing/footer";

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "RosterIQ",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  description:
    "Intelligent workforce scheduling, roster generation, coverage validation, and employee management.",
  featureList: [
    "Deterministic monthly roster generation",
    "Pod and employee management",
    "Brand-process coverage validation",
    "Availability and conflict detection",
    "Leave and comp-off management",
    "Primary and relief allocation management",
  ],
};

export default function Home() {
  return (
    <>
      <a
        href="#main-content"
        className="fixed left-4 top-3 z-[100] -translate-y-20 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform focus:translate-y-0"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main-content">
        <Hero />
        <ProblemSolution />
        <Features />
        <HowItWorks />
        <Platform />
        <Benefits />
        <FinalCta />
      </main>
      <Footer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
    </>
  );
}
