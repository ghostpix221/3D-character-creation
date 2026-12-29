# Hair type reference

The type selector is independent of hairstyle. The rows below are the `curlProfiles` coefficients. Radius and frequency are in local guide units; length is the fraction retained before style-specific adjustments. Bulk and count scale the generated silhouette and lock budget. Roughness and stiffness are baselines before user controls, not laboratory material constants.

|Type|Shape|Radius|Frequency|Length|Bulk|Count|Roughness|Stiffness|
|---|---|---:|---:|---:|---:|---:|---:|---:|
|1A|Very fine straight|.003|.35|1|.76|.86|.43|.37|
|1B|Straight, slight movement|.014|.49|1|.88|.92|.45|.39|
|1C|Full straight with a bend|.029|.55|.98|1|.97|.46|.43|
|2A|Gentle wave|.054|.65|.965|1.08|1|.48|.45|
|2B|Defined S wave|.092|.77|.935|1.17|1.02|.50|.48|
|2C|Deep, voluminous waves|.124|.94|.889|1.26|1.05|.52|.51|
|3A|Loose ringlets|.167|1.15|.814|1.32|1.12|.56|.54|
|3B|Spring curls|.124|1.67|.73|1.44|1.17|.60|.60|
|3C|Tight corkscrews|.09|2.36|.655|1.52|1.23|.63|.64|
|4A|Tight coils|.063|3.1|.575|1.63|1.28|.65|.71|
|4B|Irregular Z coils|.057|3.65|.493|1.74|1.35|.69|.78|
|4C|Dense high-shrinkage microcoils|.042|4.85|.402|1.85|1.45|.72|.83|

Curl paths displace actual vertices. Waves use a reduced second-axis component, ringlets use both axes and 4B uses a triangular component with an irregular secondary period. The same cut was rendered for the type comparison in `qa/types.jpg`. The reference is an artistic system, not a classification of people.
