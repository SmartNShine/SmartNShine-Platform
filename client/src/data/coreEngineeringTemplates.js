export const CORE_ENGINEERING_CATEGORY = "Core Engineering";

const coreTemplates = {
  professionalv2: {
    name: "Mechanical & Automotive Engineering",
    branches: ["mechanical", "automobile"],
    description: "Show CAD drawings, thermal or structural analysis, prototype builds, and validation results.",
    features: ["CAD & Simulation", "Prototyping", "Design Validation"],
  },
  minimal: {
    name: "Civil & Environmental Engineering",
    branches: ["civil", "environmental", "agricultural"],
    description: "Highlight structural or site design, surveying, water systems, and field or lab findings.",
    features: ["Design Calculations", "Fieldwork", "Materials & Water Testing"],
  },
  professional: {
    name: "Electrical & Power Engineering",
    branches: ["electrical", "eee"],
    description: "Present power systems, electrical machines, protection studies, and equipment testing.",
    features: ["Power Systems", "Electrical Design", "Testing"],
  },
  modern: {
    name: "Electronics & Telecom Engineering",
    branches: ["entc", "ece", "electronics"],
    description: "Show circuit and PCB design, embedded firmware, or communications projects with bench or signal measurements.",
    features: ["Circuit Design", "Embedded Systems", "RF & Communications"],
  },
  professional2: {
    name: "Chemical & Process Engineering",
    branches: ["chemical", "petroleum", "mining"],
    description: "Describe process modeling, plant or field studies, material balances, and performance measurements.",
    features: ["Process Simulation", "Plant & Field Studies", "Performance Analysis"],
  },
  impactpro: {
    name: "Industrial & Manufacturing Engineering",
    branches: ["industrial", "manufacturing", "production", "textile"],
    description: "Show how you measured and improved throughput, cycle time, quality, or material usage.",
    features: ["Process Improvement", "Production Planning", "Quality Control"],
  },
  githubstyle: {
    name: "Instrumentation, Controls & Robotics",
    branches: ["instrumentation", "instrumentation-control", "mechatronics", "robotics"],
    description: "Highlight sensor calibration, PLC or controller work, and tests of integrated automation systems.",
    features: ["Sensors & Calibration", "PLC & Controls", "System Integration"],
  },
  nordicsplit: {
    name: "Aerospace & Marine Engineering",
    branches: ["aerospace", "marine"],
    description: "Present simulation and test evidence for aerodynamic, hydrodynamic, structural, or propulsion projects.",
    features: ["Fluid Systems", "Simulation", "Prototype Testing"],
  },
  latexacademic: {
    name: "Engineering Research & Lab Work",
    branches: ["materials", "biomedical", "biotechnology"],
    description: "Show materials or biomedical experiments, test methods, and measured findings.",
    features: ["Lab Methods", "Experimental Design", "Data Analysis"],
  },
};

export function getCoreEngineeringTemplate(id) {
  const key = id?.toLowerCase().replace(/[-_\s]/g, "");
  return Object.hasOwn(coreTemplates, key) ? coreTemplates[key] : undefined;
}

export function withCoreEngineeringDetails(template) {
  const engineering = getCoreEngineeringTemplate(template.id);
  if (!engineering) return template;

  const { name, description, features, branches } = engineering;
  return { ...template, name, description, features, branches };
}
