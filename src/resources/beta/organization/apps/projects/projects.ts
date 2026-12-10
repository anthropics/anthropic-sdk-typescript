import { APIResource } from '../../../../../core/resource';
import * as TagsAPI from './tags';
import { BetaProjectTags, TagRetrieveParams, TagUpdateParams, Tags } from './tags';

export class Projects extends APIResource {
  tags: TagsAPI.Tags = new TagsAPI.Tags(this._client);
}

Projects.Tags = Tags;

export declare namespace Projects {
  export {
    Tags as Tags,
    type BetaProjectTags as BetaProjectTags,
    type TagRetrieveParams as TagRetrieveParams,
    type TagUpdateParams as TagUpdateParams,
  };
}
