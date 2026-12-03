/** DMP July 2026: 9080 (calcium), 9090 (dextrose), 9120 (epinephrine).
 * Stock and prepared solutions must not be exchanged solely by numeric concentration.
 * These checks do not authorize an agency-specific preparation or revise any dose formula.
 */
type Policy =
  | {kind:"matching"; strength:number; unit:string; product?:RegExp; description:string}
  | {kind:"reference-only"; description:string};

export function fieldFormulationPolicy(medicationId:string,pathId:string):Policy|null{
  if(medicationId==="calcium"){
    if(pathId.startsWith("gluconate-"))return {kind:"matching",strength:100,unit:"mg",product:/^(?!.*\bchloride\b).*\bcalcium\s+gluconate\b/i,description:"Use the calcium gluconate formulation for this pathway."};
    if(pathId.startsWith("chloride-"))return {kind:"matching",strength:100,unit:"mg",product:/^(?!.*\bgluconate\b).*\bcalcium\s+chloride\b/i,description:"Use the calcium chloride formulation for this pathway."};
    return {kind:"reference-only",description:"This calcium pathway has no verified formulation mapping."};
  }
  if(medicationId==="dextrose"){
    if(pathId==="newborn-gel")return null; // The selected pathway confirms a physical 40% gel label, not a draw volume.
    if(pathId==="adult-d50")return {kind:"matching",strength:.5,unit:"g",product:/\bD\s*50(?:W)?\b|\b50\s*%/i,description:"This bolus pathway requires the D50 product."};
    if(["adult-d10","ped-d10","newborn-d10"].includes(pathId))return {kind:"matching",strength:.1,unit:"g",product:/\bD\s*10(?:W)?\b|\b10\s*%/i,description:"This pathway requires the D10 product."};
    return {kind:"reference-only",description:"This dextrose pathway has no verified formulation mapping."};
  }
  if(medicationId==="epinephrine"){
    if(pathId==="infusion")return null; // Existing reference-only infusion preparation, not a calculated draw.
    if(["arrest-adult","arrest-ped","brady-ped"].includes(pathId))return {kind:"matching",strength:.1,unit:"mg",description:"This IV/IO pathway requires the arrest-strength formulation."};
    if(["allergy-adult","allergy-ped-small","allergy-ped-large","allergy-ped-infant","stridor"].includes(pathId))return {kind:"matching",strength:1,unit:"mg",description:"This pathway requires the formulation specified in DMP 9120."};
    return {kind:"reference-only",description:"Use the approved department preparation or direct Base order. The calculator cannot substitute a stock concentration for a prepared solution."};
  }
  return null;
}

export function matchesFieldFormulation(policy:Policy|null,label:string,strength:number,unit:string){
  return !policy||(policy.kind==="matching"&&unit===policy.unit&&Number.isFinite(strength)&&
    Math.abs(strength-policy.strength)<1e-9&&(!policy.product||policy.product.test(label)));
}
