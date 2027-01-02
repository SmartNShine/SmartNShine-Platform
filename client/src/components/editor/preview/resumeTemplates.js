import ClassicTemplate from "@/components/templates/ClassicTemplate";
import ModernTemplate from "@/components/templates/ModernTemplate";
import MinimalTemplate from "@/components/templates/MinimalTemplate";
import ProfessionalTemplate from "@/components/templates/ProfessionalTemplate";
import ProfessionalV2Template from "@/components/templates/ProfessionalV2Template";
import ExecutiveTemplate from "@/components/templates/ExecutiveTemplate";
import TechTemplate from "@/components/templates/TechTemplate";
import Creative2Template from "@/components/templates/Creative2Template";
import StrategicLeadershipTemplate from "@/components/templates/StrategicLeadershipTemplate";
import ImpactProTemplate from "@/components/templates/ImpactProTemplate";
import GitHubStyleTemplate from "@/components/templates/GitHubStyleTemplate";
import StructuredPhotoTemplate from "@/components/templates/StructuredPhotoTemplate";
import SiliconValleyTemplate from "@/components/templates/SiliconValleyTemplate";
import LatexAcademicTemplate from "@/components/templates/LatexAcademicTemplate";
import NordicSplitTemplate from "@/components/templates/NordicSplitTemplate";
import Professional2Template from "@/components/templates/Professional2Template";

const templates = {
  classic: ClassicTemplate,
  modern: ModernTemplate,
  minimal: MinimalTemplate,
  professional: ProfessionalTemplate,
  "professional-v2": ProfessionalV2Template,
  "professional-2": Professional2Template,
  professional2: Professional2Template,
  executive: ExecutiveTemplate,
  tech: TechTemplate,
  GitHubStyle: GitHubStyleTemplate,
  "github-style": GitHubStyleTemplate,
  creative2: Creative2Template,
  "creative-2": Creative2Template,
  "strategic-leader": StrategicLeadershipTemplate,
  "strategic-leadership": StrategicLeadershipTemplate,
  "stratergic-leader": StrategicLeadershipTemplate,
  "impact-pro": ImpactProTemplate,
  "structured-photo": StructuredPhotoTemplate,
  "silicon-valley": SiliconValleyTemplate,
  siliconValley: SiliconValleyTemplate,
  "latex-academic": LatexAcademicTemplate,
  latexAcademic: LatexAcademicTemplate,
  "nordic-split": NordicSplitTemplate,
  nordicSplit: NordicSplitTemplate,
};

export function getResumeTemplate(template) {
  return templates[template] || ClassicTemplate;
}
