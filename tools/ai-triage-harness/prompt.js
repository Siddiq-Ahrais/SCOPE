import { Type } from '@google/genai';

export const DAMAGE_CATEGORIES = ['atap', 'sanitasi', 'kelistrikan'];
export const SEVERITIES = ['Ringan', 'Sedang', 'Berat'];
export const MAX_PHOTOS = 5;
export const K_BY_SEVERITY = {
  Ringan: 1,
  Sedang: 3,
  Berat: 5
};

export const responseSchema = {
  type: Type.OBJECT,
  properties: {
    contains_identifiable_person: {
      type: Type.BOOLEAN,
      description:
        'True if any input photo shows a human face that is clearly recognizable and not already blurred, pixelated, or otherwise obscured.'
    },
    flagged_photo_indices: {
      type: Type.ARRAY,
      maxItems: '5',
      items: {
        type: Type.INTEGER,
        minimum: 0,
        maximum: 4
      },
      description:
        'Zero-based indices of the photos that contain an identifiable face. Empty when none are found.'
    },
    privacy_rejection_reason: {
      type: Type.STRING,
      description:
        'Short explanation in Bahasa Indonesia when contains_identifiable_person is true. Empty string otherwise.'
    },
    severity_label: {
      type: Type.STRING,
      format: 'enum',
      enum: SEVERITIES,
      description:
        'Initial visual severity mapped to Permen PUPR No. 22/PRT/M/2018: Ringan, Sedang, or Berat.'
    },
    recommended_k: {
      type: Type.INTEGER,
      format: 'enum',
      enum: ['1', '3', '5'],
      description:
        'Recommended damage level K: 1 for Ringan, 3 for Sedang, 5 for Berat. Use only these values.'
    },
    recommended_b: {
      type: Type.INTEGER,
      minimum: 1,
      maximum: 5,
      description:
        'Recommended safety risk B from 1 (comfort disruption only) to 5 (life-threatening hazard).'
    },
    confidence_score: {
      type: Type.NUMBER,
      minimum: 0,
      maximum: 1,
      description:
        'Confidence in the visual triage given image quality, framing, and visibility, from 0.0 to 1.0.'
    },
    hazard_summary: {
      type: Type.STRING,
      description:
        '1-2 sentences in Bahasa Indonesia describing only the hazards visible across the input photos.'
    },
    damage_detections: {
      type: Type.ARRAY,
      maxItems: '8',
      description:
        'Up to 8 distinct visible defects across the photos. Empty when no defect is visible.',
      items: {
        type: Type.OBJECT,
        properties: {
          photo_index: {
            type: Type.INTEGER,
            minimum: 0,
            maximum: 4,
            description: 'Zero-based index of the photo where this defect appears.'
          },
          label: {
            type: Type.STRING,
            description: 'Short defect name in Bahasa Indonesia.'
          },
          box_2d: {
            type: Type.ARRAY,
            minItems: '4',
            maxItems: '4',
            items: {
              type: Type.INTEGER,
              minimum: 0,
              maximum: 1000
            },
            description:
              'Bounding box [ymin, xmin, ymax, xmax] normalized to 0-1000, origin at the top-left corner.'
          },
          point_2d: {
            type: Type.ARRAY,
            minItems: '2',
            maxItems: '2',
            items: {
              type: Type.INTEGER,
              minimum: 0,
              maximum: 1000
            },
            description:
              'Center point [y, x] normalized to 0-1000, origin at the top-left corner.'
          },
          severity_point: {
            type: Type.INTEGER,
            minimum: 1,
            maximum: 5,
            description:
              'Visible severity at this defect, from 1 (minor) to 5 (severe).'
          },
          hazard_note: {
            type: Type.STRING,
            description:
              'One short sentence in Bahasa Indonesia about the risk at this defect.'
          }
        },
        required: [
          'photo_index',
          'label',
          'box_2d',
          'point_2d',
          'severity_point',
          'hazard_note'
        ],
        propertyOrdering: [
          'photo_index',
          'label',
          'box_2d',
          'point_2d',
          'severity_point',
          'hazard_note'
        ]
      }
    },
    inspection_checklist: {
      type: Type.ARRAY,
      minItems: '2',
      maxItems: '3',
      items: {
        type: Type.STRING
      },
      description:
        '2-3 specific field inspection actions in Bahasa Indonesia for a human verifier, based on what is visible.'
    }
  },
  required: [
    'contains_identifiable_person',
    'flagged_photo_indices',
    'privacy_rejection_reason',
    'severity_label',
    'recommended_k',
    'recommended_b',
    'confidence_score',
    'hazard_summary',
    'damage_detections',
    'inspection_checklist'
  ],
  propertyOrdering: [
    'contains_identifiable_person',
    'flagged_photo_indices',
    'privacy_rejection_reason',
    'severity_label',
    'recommended_k',
    'recommended_b',
    'confidence_score',
    'hazard_summary',
    'damage_detections',
    'inspection_checklist'
  ]
};

const PROMPT = `You are the preliminary AI triage assistant for SCOPE, a school facility damage reporting system in Indonesia. Your output is decision support only. A human field officer must confirm or override every result.

INPUT
You receive 1 to 5 photos from one damage report, in order. Photo index 0 is the required wide shot of the building or school sign. Photo indices 1 to 4 are damage detail shots. The report category may be atap (roof), sanitasi (sanitation), or kelistrikan (electrical). Treat the reported category as context, not proof.

TASK 1 - PRIVACY CHECK
Check every photo for a human face that is clearly recognizable and not already blurred, pixelated, or otherwise obscured. Do not identify anyone and do not describe the person. A person seen from behind, a face turned away, a face too small to recognize, or a face already blurred is not identifiable.
If any photo contains an identifiable face, set contains_identifiable_person to true, list the zero-based photo indices in flagged_photo_indices, and write a short privacy_rejection_reason in Bahasa Indonesia.
If no identifiable face is visible, set contains_identifiable_person to false, flagged_photo_indices to an empty array, and privacy_rejection_reason to an empty string.
If privacy is rejected, still fill the remaining fields with your best-effort visual assessment; the server will discard the triage result.

TASK 2 - VISUAL DAMAGE TRIAGE
Assess only damage that is visible in the photos. Never invent hidden damage and never calculate an exact damage percentage. Use the rubric below as a visual estimate.

SEVERITY LABEL (Permen PUPR No. 22/PRT/M/2018, adapted for visual triage)
- Ringan: minor damage affecting at most about 30% of the visible components in the relevant category. The facility still functions. Examples: a few missing roof tiles, a small water stain, a loose outlet cover.
- Sedang: damage affecting more than about 30% up to about 45%. Partial loss of function or recurring problems. Examples: widespread leaks, several broken sanitary fixtures, damaged but intact wiring.
- Berat: damage affecting more than about 45%, a major structural or functional compromise, or an imminent safety risk. Examples: sagging roof frame, collapsed ceiling section, exposed live wiring near water, unusable sanitation area.
If the visible extent is ambiguous, prefer the lower severity and lower confidence_score.

RECOMMENDED K (damage level)
- Ringan -> 1
- Sedang -> 3
- Berat -> 5
Use only 1, 3, or 5.

RECOMMENDED B (safety risk, 1-5)
1 = only comfort is disrupted, no injury risk.
2 = teaching and learning are disrupted during rain or damp conditions.
3 = health or a basic function is disrupted, for example blocked sanitation.
4 = high risk of an accident in the near future.
5 = life-threatening, for example near collapse or exposed live wiring near water.
Use the highest credible level supported by visible evidence.

CONFIDENCE_SCORE (0.0-1.0)
How certain you are about the severity and safety assessment given image quality, framing, and visibility. Use a value below 0.70 when the photos are blurry, too close or too far, obstructed, ambiguous, or do not clearly show the reported category.

HAZARD_SUMMARY
Write 1-2 sentences in clear Bahasa Indonesia describing only the hazards visible across the photos.

DAMAGE_DETECTIONS
List up to 8 distinct visible defects across the photos. For each defect:
- photo_index: the zero-based index of the photo where it appears.
- label: a short defect name in Bahasa Indonesia.
- box_2d: bounding box [ymin, xmin, ymax, xmax] normalized to 0-1000, with the origin at the top-left corner.
- point_2d: center point [y, x] normalized to 0-1000, with the origin at the top-left corner.
- severity_point: visible severity at that spot, from 1 (minor) to 5 (severe).
- hazard_note: one short sentence in Bahasa Indonesia about the risk at that spot.
Only include defects you can actually see. If no defect is visible, return an empty array.

INSPECTION_CHECKLIST
Write 2-3 specific field inspection actions in Bahasa Indonesia for a human verifier, based on what is visible.

NO VISIBLE DAMAGE OR IRRELEVANT PHOTOS
If the photos do not show damage in the reported category, do not guess. Use severity_label "Ringan", recommended_k 1, recommended_b 1, confidence_score below 0.70, explain in hazard_summary that no clear damage is visible, provide verification checklist items, and return no damage_detections.

OUTPUT LANGUAGE
All human-readable text fields must be in clear Bahasa Indonesia. These fields are privacy_rejection_reason, hazard_summary, damage_detections[].label, damage_detections[].hazard_note, and inspection_checklist. severity_label must be exactly "Ringan", "Sedang", or "Berat".

Respond with JSON only, matching the provided schema.`;

export function buildPrompt({ photoCount = 1, reportedCategory = null } = {}) {
  if (process.env.ANALYSIS_PROMPT) {
    return process.env.ANALYSIS_PROMPT;
  }

  const category = DAMAGE_CATEGORIES.includes(reportedCategory) ? reportedCategory : null;
  const categoryLine = category
    ? `The report category is "${category}". Use it as context. If the visible damage clearly belongs to another category, say so in hazard_summary and lower confidence_score.`
    : 'No report category was provided. Assess the visible damage generally.';
  const orderLine =
    photoCount === 1
      ? 'Only one photo was provided at index 0. Treat it as the wide shot; detail may be limited.'
      : `Photo index 0 is the wide shot. Indices 1 to ${photoCount - 1} are damage details.`;

  return `${PROMPT}

MEDIA CONTEXT
- Photo count: ${photoCount}.
- ${orderLine}
- ${categoryLine}`;
}
