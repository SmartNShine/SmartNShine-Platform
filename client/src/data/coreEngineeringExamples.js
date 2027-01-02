// Fictional project and internship evidence for the template previews.
const examples = {
  mechanical: {
    name: "Lightweight Motor Mount",
    technologies: ["SolidWorks", "ANSYS", "Finite Element Analysis", "Dial Indicator"],
    bullets: [
      "Redesigned a motor mount in SolidWorks and reduced its modeled mass by 12%.",
      "Compared simulated deflection with three bench measurements under the same test load.",
    ],
    focus: "mechanical design, structural analysis, and prototype validation",
    coursework: ["Machine Design", "Strength of Materials", "Heat Transfer"],
    internship: {
      position: "Mechanical Design Intern",
      company: "Example Precision Works",
      bullets: [
        "Updated 12 fixture drawings and checked dimensions and tolerances against inspection records.",
        "Assembled a trial jig and recorded repeatability across ten part placements.",
      ],
    },
    secondProject: {
      name: "Heat Sink Cooling Comparison",
      technologies: ["Thermocouples", "Thermal Testing"],
      bullets: ["Compared two fin layouts under the same heater load and plotted steady-state temperature rise."],
    },
  },
  automobile: {
    name: "Vehicle Suspension Geometry Study",
    technologies: ["SolidWorks", "MATLAB", "Suspension Kinematics"],
    bullets: ["Modeled a double-wishbone suspension and plotted camber change across 60 mm of wheel travel."],
    focus: "vehicle dynamics, suspension design, and component testing",
    coursework: ["Automotive Chassis", "Vehicle Dynamics", "Automotive Materials"],
    internship: {
      position: "Vehicle Testing Intern",
      company: "Example Mobility Lab",
      bullets: [
        "Recorded alignment and ride-height readings on three training vehicles before test runs.",
        "Reviewed test logs and flagged runs with inconsistent tire pressures for repeat measurement.",
      ],
    },
    secondProject: {
      name: "Brake Rotor Cooling Study",
      technologies: ["Thermal Analysis", "Infrared Thermometry"],
      bullets: ["Tracked rotor cooldown on a teaching rig and compared temperature trends with the thermal model."],
    },
  },
  civil: {
    name: "Reinforced Concrete Frame Design",
    technologies: ["ETABS", "AutoCAD", "Structural Analysis", "Quantity Takeoff"],
    bullets: [
      "Modeled a four-storey concrete frame in ETABS and checked beam and column load paths.",
      "Prepared reinforcement drawings and reconciled the concrete quantity takeoff with hand calculations.",
    ],
    focus: "structural design, quantity estimation, and site documentation",
    coursework: ["Structural Analysis", "Concrete Technology", "Surveying"],
    internship: {
      position: "Site Engineering Intern",
      company: "Example Structures and Survey",
      bullets: [
        "Checked reinforcement schedules against site drawings before two supervised pour inspections.",
        "Logged concrete cube samples and reconciled test results with the site quality register.",
      ],
    },
    secondProject: {
      name: "Campus Drainage Survey",
      technologies: ["Total Station", "AutoCAD", "Site Grading"],
      bullets: ["Surveyed 24 spot levels and drew a drainage profile showing two low points where water collected."],
    },
  },
  environmental: {
    name: "Campus Stormwater Runoff Study",
    technologies: ["EPA SWMM", "QGIS", "Hydrology"],
    bullets: ["Mapped three drainage areas and compared simulated peak runoff with and without a detention basin."],
    focus: "stormwater modeling, water quality, and field sampling",
    coursework: ["Water and Wastewater Treatment", "Hydrology", "Environmental Monitoring"],
    internship: {
      position: "Water Quality Intern",
      company: "Example Water Testing Centre",
      bullets: [
        "Recorded pH, turbidity, and conductivity readings for 24 routine water samples.",
        "Checked field logs against sample labels and prepared a weekly trend chart for the lab team.",
      ],
    },
    secondProject: {
      name: "Rain Garden Infiltration Survey",
      technologies: ["Field Sampling", "Spreadsheet Analysis"],
      bullets: ["Measured infiltration at five campus locations and ranked them by drainage rate and available area."],
    },
  },
  agricultural: {
    name: "Drip Irrigation Uniformity Test",
    technologies: ["Hydraulics", "Soil Moisture Sensors", "Excel"],
    bullets: ["Measured emitter flow at 12 locations and identified where pressure variation reduced irrigation uniformity."],
    focus: "irrigation design, soil-water monitoring, and field trials",
    coursework: ["Irrigation Engineering", "Soil and Water Conservation", "Farm Machinery"],
    internship: {
      position: "Irrigation Field Intern",
      company: "Example Agricultural Research Farm",
      bullets: [
        "Logged soil moisture and irrigation duration across four demonstration plots.",
        "Compared field readings with the watering schedule and marked zones that needed closer monitoring.",
      ],
    },
    secondProject: {
      name: "Solar Pump Water Delivery Study",
      technologies: ["Flow Measurement", "Solar Pump Sizing"],
      bullets: ["Measured delivery at three pump heads and estimated daily water output for a demonstration plot."],
    },
  },
  electrical: {
    name: "Distribution Feeder Protection Study",
    technologies: ["ETAP", "Short-Circuit Analysis", "Relay Coordination"],
    bullets: [
      "Modeled a distribution feeder in ETAP and calculated fault current at three buses.",
      "Compared upstream and downstream relay curves and documented coordination margins for the modeled cases.",
    ],
    focus: "power distribution, protection coordination, and electrical equipment testing",
    coursework: ["Power Systems", "Electrical Machines", "Switchgear and Protection"],
    internship: {
      position: "Electrical Maintenance Intern",
      company: "Example Power Systems Workshop",
      bullets: [
        "Updated single-line drawings and equipment records for four distribution panels.",
        "Compiled supervised motor test readings and compared them with nameplate ratings.",
      ],
    },
    secondProject: {
      name: "Campus Load and Power Factor Study",
      technologies: ["Power Quality Meter", "Excel"],
      bullets: ["Compared three days of metered load and identified when low power factor coincided with peak demand."],
    },
  },
  eee: {
    name: "Variable-Speed Motor Drive Test",
    technologies: ["MATLAB/Simulink", "Power Electronics", "Oscilloscope"],
    bullets: ["Compared simulated and measured motor speed at four load points on a teaching rig."],
    focus: "motor drives, power conversion, and hardware verification",
    coursework: ["Power Electronics", "Control Systems", "Electrical Drives"],
    internship: {
      position: "Electrical Test Intern",
      company: "Example Drives and Controls",
      bullets: [
        "Recorded voltage, speed, and current readings during supervised drive bench checks.",
        "Tracked retests in the validation log and summarized cases that exceeded speed tolerance.",
      ],
    },
    secondProject: {
      name: "DC Converter Ripple Study",
      technologies: ["LTspice", "Oscilloscope"],
      bullets: ["Compared predicted and measured output ripple at three load settings on a teaching module."],
    },
  },
  ece: {
    name: "Digital Receiver Performance Study",
    technologies: ["GNU Radio", "Software-Defined Radio", "QPSK", "Signal Processing"],
    bullets: ["Built a lab receiver and plotted bit error rate across five signal-to-noise settings."],
    focus: "digital communications, RF measurements, and receiver testing",
    coursework: ["Digital Communication", "Signals and Systems", "Antennas"],
    internship: {
      position: "Communications Lab Intern",
      company: "Example Wireless Systems Lab",
      bullets: [
        "Logged received signal strength at 18 test points and mapped variation across the lab floor.",
        "Compared two antenna orientations and presented the repeatability of the measurements.",
      ],
    },
    secondProject: {
      name: "Indoor Link Budget Check",
      technologies: ["Spectrum Analyzer", "Link Budgets"],
      bullets: ["Compared estimated path loss with bench measurements at four transmitter-to-receiver distances."],
    },
  },
  electronics: {
    name: "Low-Noise Sensor Interface Board",
    technologies: ["KiCad", "LTspice", "Oscilloscope", "Analog Circuits"],
    bullets: ["Designed a two-layer interface PCB and compared measured amplifier gain with simulation."],
    focus: "analog circuit design, PCB bring-up, and bench measurements",
    coursework: ["Analog Circuits", "Digital Electronics", "Electronic Instrumentation"],
    internship: {
      position: "Electronics Test Intern",
      company: "Example Circuit Lab",
      bullets: [
        "Logged supply current and sensor output for 16 prototype boards during supervised bench tests.",
        "Traced three out-of-range readings to connector seating and documented the repeat checks.",
      ],
    },
    secondProject: {
      name: "Active Filter Frequency Response",
      technologies: ["Function Generator", "Frequency Response"],
      bullets: ["Swept the input across the passband and compared measured cutoff frequency with simulation."],
    },
  },
  chemical: {
    name: "Distillation Column Energy Study",
    technologies: ["Aspen Plus", "Material Balances", "Energy Balances", "Excel"],
    bullets: [
      "Modeled a binary separation in Aspen Plus and checked the material balance against hand calculations.",
      "Compared four reflux settings and reported the lowest simulated energy demand at the target purity.",
    ],
    focus: "process simulation, material balances, and plant performance analysis",
    coursework: ["Mass Transfer", "Process Control", "Chemical Engineering Thermodynamics"],
    internship: {
      position: "Process Engineering Intern",
      company: "Example Process Plant",
      bullets: [
        "Reconciled flow and temperature readings with process diagrams for two utility loops.",
        "Prepared a three-week steam-use trend and flagged shifts with unusual consumption.",
      ],
    },
    secondProject: {
      name: "Heat Exchanger Performance Audit",
      technologies: ["Heat Transfer", "Energy Balances"],
      bullets: ["Estimated heat duty using pilot rig measurements and compared the result with the design calculation."],
    },
  },
  petroleum: {
    name: "Reservoir Production Forecast",
    technologies: ["Material Balance", "Decline Curve Analysis", "Excel"],
    bullets: ["Compared two decline models using a synthetic production dataset and reported forecast sensitivity."],
    focus: "reservoir analysis, production forecasting, and interpreting field data",
    coursework: ["Reservoir Engineering", "Production Engineering", "Petrophysics"],
    internship: {
      position: "Reservoir Data Intern",
      company: "Example Reservoir Studies Centre",
      bullets: [
        "Checked monthly pressure and production records for missing entries and unit inconsistencies.",
        "Summarized how historical data gaps affected the forecast range for a training case.",
      ],
    },
    secondProject: {
      name: "Core Porosity Data Comparison",
      technologies: ["Petrophysics", "Spreadsheet Modeling"],
      bullets: ["Compared porosity estimates across eight training samples and charted the difference by sample type."],
    },
  },
  mining: {
    name: "Haulage Cycle Time Study",
    technologies: ["Mine Planning", "Cycle-Time Analysis", "Excel"],
    bullets: ["Analyzed 30 simulated haul cycles and identified the loading stage as the main source of queue time."],
    focus: "surface mine planning, haulage analysis, and field reporting",
    coursework: ["Mine Surveying", "Surface Mine Planning", "Mine Environmental Engineering"],
    internship: {
      position: "Mine Planning Intern",
      company: "Example Quarry Operations",
      bullets: [
        "Reconciled daily load counts with weighbridge reports and flagged missing entries.",
        "Mapped haul distances and compared planned and recorded cycle times for two routes.",
      ],
    },
    secondProject: {
      name: "Quarry Stockpile Volume Survey",
      technologies: ["QGIS", "Terrain Models"],
      bullets: ["Estimated stockpile volume from survey points and compared it with the dispatch-based inventory estimate."],
    },
  },
  industrial: {
    name: "Assembly Cell Line Balancing",
    technologies: ["Time Study", "Value Stream Mapping", "Excel"],
    bullets: [
      "Timed 30 cycles on a teaching assembly line and mapped the longest work sequence.",
      "Rebalanced tasks across stations and verified a 14% shorter average cycle in a repeat trial.",
    ],
    focus: "work measurement, production planning, and process improvement",
    coursework: ["Operations Research", "Work Study", "Quality Engineering"],
    internship: {
      position: "Industrial Engineering Intern",
      company: "Example Assembly Systems",
      bullets: [
        "Tracked downtime reasons across 12 shifts and grouped them in a Pareto chart.",
        "Built a production handover sheet that separated material waits from equipment stops.",
      ],
    },
    secondProject: {
      name: "Warehouse Picking Route Study",
      technologies: ["Layout Planning", "Distance Analysis"],
      bullets: ["Compared two storage layouts using order histories and estimated travel distance for 40 sample orders."],
    },
  },
  manufacturing: {
    name: "Machined Part Dimensional Study",
    technologies: ["CNC Machining", "GD&T", "Statistical Process Control"],
    bullets: ["Measured 25 parts against the drawing and used a control chart to investigate dimensional variation."],
    focus: "machining, dimensional quality, and manufacturing process control",
    coursework: ["Manufacturing Processes", "Metrology", "Engineering Materials"],
    internship: {
      position: "Manufacturing Quality Intern",
      company: "Example Machining Works",
      bullets: [
        "Inspected bore diameters and flatness on 30 machined parts and recorded results by batch.",
        "Reviewed defect notes with the quality team and revised the inspection sequence for repeat jobs.",
      ],
    },
    secondProject: {
      name: "Milling Surface Finish Trial",
      technologies: ["Surface Roughness", "Process Planning"],
      bullets: ["Compared surface roughness across three feed settings and documented the trade-off with cycle time."],
    },
  },
  production: {
    name: "Tool Changeover Improvement",
    technologies: ["SMED", "Work Study", "Process Mapping"],
    bullets: ["Recorded five changeovers and tested a revised setup sequence that reduced average idle time."],
    focus: "production throughput, shop-floor scheduling, and setup improvement",
    coursework: ["Production Planning", "Manufacturing Systems", "Maintenance Engineering"],
    internship: {
      position: "Production Planning Intern",
      company: "Example Production Works",
      bullets: [
        "Tracked planned and actual output across ten shifts and reconciled shortfalls with downtime logs.",
        "Prepared a machine-loading sheet that flagged jobs at risk of missing their scheduled start.",
      ],
    },
    secondProject: {
      name: "Batch Scheduling Simulation",
      technologies: ["Capacity Planning", "Spreadsheet Modeling"],
      bullets: ["Compared batch sequences against due dates and measured their effect on machine idle time."],
    },
  },
  textile: {
    name: "Fabric Strength and Shrinkage Study",
    technologies: ["Textile Testing", "Tensile Testing", "Excel"],
    bullets: ["Tested three fabric constructions and compared tensile strength and dimensional change after washing."],
    focus: "fabric testing, textile quality, and production data analysis",
    coursework: ["Fabric Manufacturing", "Textile Testing", "Fibre Science"],
    internship: {
      position: "Textile Quality Intern",
      company: "Example Fabric Testing Centre",
      bullets: [
        "Recorded fabric weight and visual defects for 18 fabric rolls and grouped findings by batch.",
        "Reconciled lab measurements with inspection records and updated the sample tracking register.",
      ],
    },
    secondProject: {
      name: "Weave Density and Airflow Study",
      technologies: ["Air Permeability Testing", "Fabric Analysis"],
      bullets: ["Compared airflow readings for four samples and related the change to measured weave density."],
    },
  },
  instrumentation: {
    name: "Temperature Sensor Calibration Bench",
    technologies: ["RTD", "Data Acquisition", "Calibration", "LabVIEW"],
    bullets: [
      "Calibrated an RTD against a reference instrument at five temperature points.",
      "Plotted the residual error and documented repeatability and measurement uncertainty.",
    ],
    focus: "sensor calibration, data acquisition, and measurement uncertainty",
    coursework: ["Sensors and Transducers", "Industrial Instrumentation", "Measurement Systems"],
    internship: {
      position: "Instrumentation Lab Intern",
      company: "Example Calibration Centre",
      bullets: [
        "Compared pressure gauge readings with reference values during supervised bench checks.",
        "Updated calibration records and separated repeat measurements from readings needing review.",
      ],
    },
    secondProject: {
      name: "Flow Meter Accuracy Check",
      technologies: ["Flow Measurement", "Error Analysis"],
      bullets: ["Compared indicated flow with reference measurements across four settings and plotted the measurement error."],
    },
  },
  "instrumentation-control": {
    name: "Closed-Loop Water Level Control",
    technologies: ["PLC", "PID Control", "Level Sensors"],
    bullets: ["Tuned a PID loop on a water tank trainer and compared settling time across three settings."],
    focus: "process control, PLC logic, and instrument verification",
    coursework: ["Process Control", "Industrial Automation", "Sensors and Transducers"],
    internship: {
      position: "Control Systems Intern",
      company: "Example Process Controls Lab",
      bullets: [
        "Verified input and output tags against drawings on a supervised control trainer.",
        "Recorded alarm and interlock responses across six test cases and updated the commissioning checklist.",
      ],
    },
    secondProject: {
      name: "Temperature Loop Response Test",
      technologies: ["PID Control", "Trend Logging"],
      bullets: ["Compared overshoot and settling times across three controller settings on a bench trainer."],
    },
  },
  mechatronics: {
    name: "Automated Parts Sorting Station",
    technologies: ["PLC", "Pneumatics", "Photoelectric Sensors"],
    bullets: ["Integrated sensors and pneumatic actuators and logged sorting accuracy over 60 test cycles."],
    focus: "mechanical assembly, sensor integration, and automation testing",
    coursework: ["Mechatronic Systems", "Industrial Automation", "Machine Design"],
    internship: {
      position: "Automation Lab Intern",
      company: "Example Automation Studio",
      bullets: [
        "Checked proximity sensor alignment and recorded actuator timing on a training conveyor.",
        "Documented fault cases and retested the station after two fixture adjustments.",
      ],
    },
    secondProject: {
      name: "Closed-Loop Positioning Stage",
      technologies: ["Stepper Motors", "Encoder Feedback"],
      bullets: ["Measured positioning error across 20 moves and compared open-loop and feedback-assisted trials."],
    },
  },
  robotics: {
    name: "Robot Arm Repeatability Test",
    technologies: ["ROS 2", "Kinematics", "Motion Planning"],
    bullets: ["Programmed a teaching arm to follow a pick-and-place path and measured endpoint variation across 20 trials."],
    focus: "robot motion, perception, and system integration",
    coursework: ["Robot Kinematics", "Control Systems", "Machine Vision"],
    internship: {
      position: "Robotics Integration Intern",
      company: "Example Robotics Lab",
      bullets: [
        "Logged completion times and interruptions during repeated simulator runs.",
        "Annotated collision cases and checked the revised paths against the same workspace constraints.",
      ],
    },
    secondProject: {
      name: "Vision-Guided Part Orientation",
      technologies: ["OpenCV", "Camera Calibration"],
      bullets: ["Measured orientation error on 40 images and reported how lighting affected detection accuracy."],
    },
  },
  aerospace: {
    name: "Low-Speed Wing Performance Study",
    technologies: ["XFOIL", "Wind Tunnel", "Aerodynamics", "MATLAB"],
    bullets: [
      "Modeled lift and drag for two airfoil profiles across a range of angles of attack.",
      "Compared predicted lift with wind-tunnel measurements and reported where the results diverged.",
    ],
    focus: "aerodynamics, structural simulation, and experimental validation",
    coursework: ["Aerodynamics", "Aircraft Structures", "Flight Mechanics"],
    internship: {
      position: "Aerodynamics Lab Intern",
      company: "Example Applied Aerodynamics Lab",
      bullets: [
        "Set up force-balance recordings for supervised wind-tunnel tests and checked sensor zero drift.",
        "Plotted lift and drag trends and flagged runs affected by alignment changes.",
      ],
    },
    secondProject: {
      name: "Composite Wing Spar Deflection Study",
      technologies: ["Finite Element Analysis", "Composite Structures"],
      bullets: ["Compared modeled tip deflection with bench readings at three loads and summarized model limitations."],
    },
  },
  marine: {
    name: "Model Hull Resistance Test",
    technologies: ["Naval Architecture", "Tow Tank Testing", "Data Analysis"],
    bullets: ["Measured drag on a scale hull at four tow speeds and compared the resistance curve with predictions."],
    focus: "hull performance, marine systems, and test data analysis",
    coursework: ["Naval Architecture", "Marine Propulsion", "Marine Auxiliary Systems"],
    internship: {
      position: "Marine Systems Intern",
      company: "Example Marine Engineering Workshop",
      bullets: [
        "Recorded pump flow and head readings during three supervised training rig tests.",
        "Updated inspection logs and compared operating points with equipment reference curves.",
      ],
    },
    secondProject: {
      name: "Small Craft Stability Study",
      technologies: ["Hydrostatics", "Spreadsheet Modeling"],
      bullets: ["Compared predicted and measured heel angles under three weight distributions on a scale model."],
    },
  },
  materials: {
    name: "Aluminium Heat Treatment Study",
    technologies: ["Metallography", "Optical Microscopy", "Hardness Testing"],
    bullets: [
      "Prepared samples from three heat-treatment conditions and measured hardness at five points per sample.",
      "Compared microscope images and hardness readings to explain differences between the sample groups.",
    ],
    focus: "materials characterization, mechanical testing, and experimental analysis",
    coursework: ["Physical Metallurgy", "Mechanical Behaviour of Materials", "Materials Characterization"],
    internship: {
      position: "Materials Testing Intern",
      company: "Example Materials Lab",
      bullets: [
        "Prepared and labeled 18 metal specimens for supervised microscopy and hardness tests.",
        "Checked repeat readings against the lab procedure and plotted variation by specimen batch.",
      ],
    },
    secondProject: {
      name: "Polymer Impact Strength Comparison",
      technologies: ["Impact Testing", "Data Analysis"],
      bullets: ["Compared impact test results for three polymer grades and summarized the range within each sample group."],
    },
  },
  biomedical: {
    name: "Optical Pulse Sensor Bench Test",
    technologies: ["Biomedical Instrumentation", "Signal Filtering", "MATLAB"],
    bullets: ["Compared signal noise before and after filtering using a bench-generated pulse waveform."],
    focus: "biomedical instrumentation, signal analysis, and bench validation",
    coursework: ["Biomedical Sensors", "Physiological Signal Processing", "Medical Instrumentation"],
    internship: {
      position: "Biomedical Instrumentation Intern",
      company: "Example Biomedical Devices Lab",
      bullets: [
        "Recorded signal quality from a training monitor using bench-generated waveforms.",
        "Updated the test checklist and flagged readings that needed repeat verification by the lab supervisor.",
      ],
    },
    secondProject: {
      name: "Motion Sensor Repeatability Study",
      technologies: ["Inertial Sensors", "Data Visualization"],
      bullets: ["Compared repeated readings from a bench fixture and documented sensor orientation effects."],
    },
  },
  biotechnology: {
    name: "Colorimetric Assay Calibration",
    technologies: ["Spectrophotometry", "Calibration Curves", "Excel"],
    bullets: ["Built a calibration curve with reference dye solutions and compared measurement repeatability across replicates."],
    focus: "analytical measurements, assay repeatability, and lab documentation",
    coursework: ["Biochemistry", "Biostatistics", "Analytical Instrumentation"],
    internship: {
      position: "Analytical Lab Intern",
      company: "Example Applied Biotechnology Lab",
      bullets: [
        "Checked sample labels and recorded absorbance readings for a teaching lab dye panel.",
        "Reviewed replicate readings for outliers and summarized day-to-day variation in the lab log.",
      ],
    },
    secondProject: {
      name: "Spectrophotometer Repeatability Study",
      technologies: ["Reference Standards", "Statistical Analysis"],
      bullets: ["Compared repeated reference readings across three lab sessions and charted the measurement spread."],
    },
  },
};

export const getCoreEngineeringExample = (branch) => examples[branch];
