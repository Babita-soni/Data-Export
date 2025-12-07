public with sharing class DataExportObjectController {

    @AuraEnabled(cacheable=true)
    public static List<ObjectOption> getAllObjects() {
        List<ObjectOption> objectOptions = new List<ObjectOption>();

        for (Schema.SObjectType s : Schema.getGlobalDescribe().values()) {
            Schema.DescribeSObjectResult objDescribe = s.getDescribe();

            if (objDescribe.isQueryable()) {
                objectOptions.add(
                    new ObjectOption(objDescribe.getName(), objDescribe.getLabel(), false)
                );
            }
        }
        return objectOptions;
    }

    @AuraEnabled(cacheable=true)
    public static List<ObjectOption> getFieldsForObject(String objectApiName) {
        List<ObjectOption> fieldOptions = new List<ObjectOption>();

        if (String.isBlank(objectApiName)) return fieldOptions;

        Schema.SObjectType sObjectType = Schema.getGlobalDescribe().get(objectApiName);
        if (sObjectType == null) return fieldOptions;

        Map<String, Schema.SObjectField> fieldMap =
            sObjectType.getDescribe().fields.getMap();

        for (Schema.SObjectField field : fieldMap.values()) {
            Schema.DescribeFieldResult f = field.getDescribe();

            if (!f.isAccessible() || f.isCalculated()) continue;

            // Lookup fields
            if (f.getType() == Schema.DisplayType.REFERENCE) {

                for (Schema.SObjectType refObj : f.getReferenceTo()) {
                    String parentApiName = refObj.getDescribe().getName();
                    String relName = f.getRelationshipName();

                    if (String.isNotBlank(relName)) {
                        fieldOptions.add(new ObjectOption(
                            relName + '.', 
                            f.getLabel(),
                            true,
                            parentApiName
                        ));
                    }

                    fieldOptions.add(new ObjectOption(
                        f.getName(),
                        f.getLabel(),
                        true,
                        parentApiName
                    ));
                }
            }
            else {
                // Normal field
                fieldOptions.add(new ObjectOption(
                    f.getName(),
                    f.getLabel(),
                    false
                ));
            }
        }

        return fieldOptions;
    }

    @AuraEnabled(cacheable=true)
    public static List<ObjectOption> getChildRelationshipsForObject(String objectApiName) {
        List<ObjectOption> childrenList = new List<ObjectOption>();

        if (String.isBlank(objectApiName)) return childrenList;

        Schema.SObjectType sObjectType = Schema.getGlobalDescribe().get(objectApiName);
        if (sObjectType == null) return childrenList;

        List<Schema.ChildRelationship> children =
            sObjectType.getDescribe().getChildRelationships();

        Set<String> added = new Set<String>();

        for (Schema.ChildRelationship cr : children) {
            String relName = cr.getRelationshipName();
            if (String.isBlank(relName)) continue;
            if (added.contains(relName)) continue;

            added.add(relName);

            String childObject = cr.getChildSObject().getDescribe().getName();
            String childLabel = cr.getChildSObject().getDescribe().getLabel();

            ObjectOption child = new ObjectOption(
                relName,
                childLabel,
                true,
                childObject
            );
            child.isChild = true;
            child.relationshipName = relName;

            childrenList.add(child);
        }

        return childrenList;
    }

    @AuraEnabled(cacheable=false)
    public static String getObjectData(String query) {
        try {
            List<SObject> rows = Database.query(query);
            return JSON.serialize(rows);
        } catch (Exception e) {
            String errorMsg = 'MALFORMED_QUERY:\n' + query + '\n';
            errorMsg += '\nERROR at Row:1\n';
            errorMsg += e.getMessage();
            return JSON.serialize(errorMsg);
        }
    }


    private static String getLookupTarget(String objectName, String relationName) {
        Schema.SObjectType type = Schema.getGlobalDescribe().get(objectName);
        Schema.DescribeSObjectResult describe = type.getDescribe();
        Map<String, Schema.SObjectField> fields = describe.fields.getMap();

        if (fields.containsKey(relationName.replace('__r', '__c'))) {
            return fields.get(relationName.replace('__r', '__c'))
                         .getDescribe()
                         .getReferenceTo()[0]
                         .getDescribe()
                         .getName();
        }

        if (fields.containsKey(relationName + 'Id')) {
            return fields.get(relationName + 'Id')
                         .getDescribe()
                         .getReferenceTo()[0]
                         .getDescribe()
                         .getName();
        }

        return relationName;
    }



    public class ObjectOption {
        @AuraEnabled public String label;
        @AuraEnabled public Boolean isLookup;
        @AuraEnabled public String value;
        @AuraEnabled public String lookupTo;
        @AuraEnabled public Boolean isChild;
        @AuraEnabled public String relationshipName;

        public ObjectOption(String value, String label, Boolean isLookup) {
            this.value = value;
            this.label = label;
            this.isLookup = isLookup;
            this.isChild = false;
        }

        public ObjectOption(String value, String label, Boolean isLookup, String lookupTo) {
            this.value = value;
            this.label = label;
            this.isLookup = isLookup;
            this.lookupTo = lookupTo;
            this.isChild = false;
        }
    }

}
